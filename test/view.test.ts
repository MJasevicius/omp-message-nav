import { describe, expect, test } from "bun:test";
import type { Doc } from "../src/layout";
import type { Stop } from "../src/stops";
import {
	type Action,
	anchorAt,
	clampTop,
	findMatches,
	KEY_ACTIONS,
	MATCH_STEPS,
	type Move,
	moveTop,
	nextMatch,
	relocate,
	rowForStop,
	typedChar,
} from "../src/view";
import { build, type DocOptions } from "./helpers";

const doc = (rowCount: number): Doc => ({
	rows: Array.from({ length: rowCount }, (_, i) => ({ text: ` row ${i}`, stop: "s", part: `t:${i}` })),
	anchors: [
		{ row: 0, stop: 0, role: "user" },
		{ row: 5, stop: 1, role: "assistant" },
		{ row: 9, stop: 3, role: "assistant" },
		{ row: 14, stop: 4, role: "user" },
		{ row: 20, stop: 5, role: "assistant" },
	],
});

describe("moveTop", () => {
	const cases: Array<{ name: string; rows: number; top: number; move: Move; want: number }> = [
		{ name: "next goes to the following message", rows: 30, top: 0, move: "next", want: 5 },
		{ name: "next from inside a message goes to the one after it", rows: 30, top: 6, move: "next", want: 9 },
		{ name: "next on the last message stays", rows: 30, top: 20, move: "next", want: 20 },
		{ name: "next reaches a last message that starts inside the final page", rows: 25, top: 14, move: "next", want: 20 },
		{ name: "prev from a message start goes to the one before", rows: 30, top: 9, move: "prev", want: 5 },
		{ name: "prev from inside a message goes to its start", rows: 30, top: 7, move: "prev", want: 5 },
		{ name: "prev on the first message stays", rows: 30, top: 0, move: "prev", want: 0 },
		{ name: "nextPrompt skips assistant messages", rows: 30, top: 0, move: "nextPrompt", want: 14 },
		{ name: "prevPrompt skips assistant messages", rows: 30, top: 20, move: "prevPrompt", want: 14 },
		{ name: "prevPrompt from a prompt goes to the earlier prompt", rows: 30, top: 14, move: "prevPrompt", want: 0 },
		{ name: "lineUp stops at the top", rows: 30, top: 0, move: "lineUp", want: 0 },
		{ name: "pageDown keeps one row of overlap", rows: 30, top: 0, move: "pageDown", want: 9 },
		{ name: "bottom shows the last full page", rows: 40, top: 0, move: "bottom", want: 30 },
		{ name: "bottom of a short tail stops at the last message", rows: 22, top: 0, move: "bottom", want: 20 },
		{ name: "top returns to the first row", rows: 30, top: 17, move: "top", want: 0 },
		{ name: "lineDown beyond the usual end does not pull the view back up", rows: 30, top: 25, move: "lineDown", want: 25 },
		{ name: "lineUp beyond the usual end moves up one row", rows: 30, top: 25, move: "lineUp", want: 24 },
	];

	for (const c of cases) {
		test(c.name, () => {
			expect(moveTop(doc(c.rows), c.top, c.move, 10)).toBe(c.want);
		});
	}
});

describe("clampTop", () => {
	const cases: Array<{ name: string; top: number; keep?: number; want: number }> = [
		{ name: "limits to the last full page or last message", top: 25, want: 20 },
		{ name: "keeps a top line that is already past that limit", top: 25, keep: 25, want: 25 },
		{ name: "never goes below zero", top: -4, want: 0 },
		{ name: "keep never exceeds the last row", top: 35, keep: 40, want: 29 },
	];

	for (const c of cases) {
		test(c.name, () => {
			expect(clampTop(doc(30), c.top, 10, c.keep)).toBe(c.want);
		});
	}
});

describe("anchorAt and rowForStop", () => {
	const cases: Array<{ name: string; top: number; stop: number; wantAnchor: number; wantRow: number }> = [
		{ name: "exact anchor row", top: 9, stop: 3, wantAnchor: 2, wantRow: 9 },
		{ name: "inside a message", top: 12, stop: 4, wantAnchor: 2, wantRow: 14 },
		{ name: "hidden stop falls back to the visible one before it", top: 0, stop: 2, wantAnchor: 0, wantRow: 5 },
		{ name: "stop beyond the last falls back to the last", top: 29, stop: 9, wantAnchor: 4, wantRow: 20 },
	];

	for (const c of cases) {
		test(c.name, () => {
			expect(anchorAt(doc(30), c.top)).toBe(c.wantAnchor);
			expect(rowForStop(doc(30), c.stop)).toBe(c.wantRow);
		});
	}
});

describe("relocate keeps the top line", () => {
	const stops: Stop[] = [
		{ id: "u1", role: "user", text: "question", reasoning: "", tools: [] },
		{ id: "a1", role: "assistant", text: "", reasoning: "abcdefghijkl", tools: [{ label: "ls: a.ts", output: "one\ntwo\nthree\nfour" }] },
		{ id: "a2", role: "assistant", text: "answer", reasoning: "why", tools: [{ label: "read", output: "" }] },
	];
	const cases: Array<{
		name: string;
		before: DocOptions & { stops?: Stop[] };
		after: DocOptions & { stops?: Stop[] };
		top: number;
		want: { row: number; text: string };
	}> = [
		{ name: "opening reasoning below the top line", before: {}, after: { open: ["a1:reasoning"] }, top: 1, want: { row: 1, text: "   question" } },
		{ name: "opening reasoning above the top line", before: {}, after: { open: ["a1:reasoning"] }, top: 7, want: { row: 9, text: " #3 assistant" } },
		{ name: "opening tool output above the top line", before: {}, after: { open: ["a1:tool:0"] }, top: 8, want: { row: 12, text: "   [+reasoning 1]" } },
		{ name: "opening the reasoning row that is the top line", before: {}, after: { open: ["a1:reasoning"] }, top: 4, want: { row: 4, text: "   [-reasoning]" } },
		{ name: "folding reasoning above the top line", before: { open: ["a1:reasoning"] }, after: {}, top: 11, want: { row: 9, text: "   answer" } },
		{ name: "new messages arriving below", before: { stops: stops.slice(0, 2) }, after: {}, top: 4, want: { row: 4, text: "   [+reasoning 2]" } },
		{ name: "new messages arriving with reasoning open above", before: { stops: stops.slice(0, 2), open: ["a1:reasoning"] }, after: { open: ["a1:reasoning"] }, top: 6, want: { row: 6, text: "   ~ kl" } },
		{ name: "folding reasoning that holds the top line moves to its reasoning row", before: { open: ["a1:reasoning"] }, after: {}, top: 6, want: { row: 4, text: "   [+reasoning 2]" } },
		{ name: "folding output that holds the top line moves to its tool row", before: { open: ["a1:tool:0"] }, after: {}, top: 9, want: { row: 5, text: "   + ls: a.ts" } },
		{ name: "hiding the top message moves to the previous message", before: {}, after: { answersOnly: true }, top: 5, want: { row: 0, text: " #1 user" } },
		{ name: "a message dropped by a branch change moves to the one before", before: {}, after: { stops: stops.slice(0, 2) }, top: 9, want: { row: 3, text: " #2 assistant" } },
	];

	for (const c of cases) {
		test(c.name, () => {
			const previous = build(c.before.stops ?? stops, c.before);
			const next = build(c.after.stops ?? stops, c.after);
			const row = relocate(previous, c.top, next);
			expect({ row, text: next.rows[row]?.text }).toEqual(c.want);
		});
	}
});

describe("findMatches", () => {
	const stops: Stop[] = [
		{ id: "u1", role: "user", text: "Find the Answer", reasoning: "", tools: [] },
		{ id: "a1", role: "assistant", text: "answer here", reasoning: "", tools: [] },
	];
	const cases: Array<{ name: string; query: string; want: number[] }> = [
		{ name: "case-insensitive substring on visible rows", query: "ANSWER", want: [1, 4] },
		{ name: "blank query finds nothing", query: "   ", want: [] },
		{ name: "no hit", query: "zzz", want: [] },
	];

	for (const c of cases) {
		test(c.name, () => {
			expect(findMatches(build(stops, { width: 30 }), c.query)).toEqual(c.want);
		});
	}
});

describe("nextMatch", () => {
	const cases: Array<{ name: string; matches: number[]; from: number; direction: 1 | -1; want: number | undefined }> = [
		{ name: "next after the current match", matches: [2, 5, 9], from: 5, direction: 1, want: 9 },
		{ name: "next wraps to the first", matches: [2, 5, 9], from: 9, direction: 1, want: 2 },
		{ name: "previous before a position", matches: [2, 5, 9], from: 6, direction: -1, want: 5 },
		{ name: "previous wraps to the last", matches: [2, 5, 9], from: 2, direction: -1, want: 9 },
		{ name: "no matches", matches: [], from: 0, direction: 1, want: undefined },
	];

	for (const c of cases) {
		test(c.name, () => {
			expect(nextMatch(c.matches, c.from, c.direction)).toBe(c.want);
		});
	}
});

describe("typedChar", () => {
	const cases: Array<{ id: string; raw: string; want: string | undefined }> = [
		{ id: "a", raw: "a", want: "a" },
		{ id: "/", raw: "/", want: "/" },
		{ id: "space", raw: " ", want: " " },
		{ id: "shift+a", raw: "A", want: "A" },
		{ id: "ą", raw: "ą", want: "ą" },
		{ id: "unknown", raw: "ž", want: "ž" },
		{ id: "enter", raw: "\r", want: undefined },
		{ id: "up", raw: "\x1b[A", want: undefined },
		{ id: "ctrl+u", raw: "\x15", want: undefined },
	];

	for (const c of cases) {
		test(c.id, () => {
			expect(typedChar(c.id, c.raw)).toBe(c.want);
		});
	}
});

describe("KEY_ACTIONS", () => {
	const cases: Array<{ key: string; want: Action | undefined }> = [
		{ key: "]", want: "next" },
		{ key: "p", want: "prev" },
		{ key: "{", want: "prevPrompt" },
		{ key: "tab", want: "toggleReasoning" },
		{ key: "a", want: "toggleAnswersOnly" },
		{ key: "escape", want: "close" },
		{ key: "ctrl+n", want: "close" },
		{ key: "shift+down", want: undefined },
		{ key: "x", want: undefined },
	];

	for (const c of cases) {
		test(c.key, () => {
			expect(KEY_ACTIONS.get(c.key)).toBe(c.want);
		});
	}
});

describe("MATCH_STEPS", () => {
	const cases: Array<{ key: string; want: 1 | -1 | undefined }> = [
		{ key: "enter", want: 1 },
		{ key: "n", want: 1 },
		{ key: "N", want: -1 },
		{ key: "shift+n", want: -1 },
		{ key: "shift+enter", want: undefined },
		{ key: "p", want: undefined },
	];

	for (const c of cases) {
		test(c.key, () => {
			expect(MATCH_STEPS.get(c.key)).toBe(c.want);
		});
	}
});
