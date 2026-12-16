import { describe, expect, test } from "bun:test";
import type { Anchor, Toggle } from "../src/layout";
import type { Stop } from "../src/stops";
import { build, type DocOptions } from "./helpers";

const stops: Stop[] = [
	{ id: "u1", role: "user", text: "question", reasoning: "", tools: [] },
	{ id: "a1", role: "assistant", text: "", reasoning: "abcdefghijkl", tools: [{ label: "ls: a.ts", output: "one\ntwo\nthree\nfour" }] },
	{ id: "a2", role: "assistant", text: "answer", reasoning: "why", tools: [{ label: "read", output: "" }] },
];

describe("layout", () => {
	const cases: Array<{ name: string; options: DocOptions; rows: Array<[string, string]>; anchors: Anchor[] }> = [
		{
			name: "reasoning and tool output folded to one row each",
			options: {},
			rows: [
				[" #1 user", "head"],
				["   question", "t:0"],
				[" ", "gap"],
				[" #2 assistant", "head"],
				["   [+reasoning 2]", "rhead"],
				["   + ls: a.ts", "tool:0"],
				[" ", "gap"],
				[" #3 assistant", "head"],
				["   [+reasoning 1]", "rhead"],
				["   answer", "t:0"],
				["   > read", "tool:0"],
			],
			anchors: [
				{ row: 0, stop: 0, role: "user" },
				{ row: 3, stop: 1, role: "assistant" },
				{ row: 7, stop: 2, role: "assistant" },
			],
		},
		{
			name: "opened reasoning wraps and opened output is capped",
			options: { open: ["a1:reasoning", "a1:tool:0"] },
			rows: [
				[" #1 user", "head"],
				["   question", "t:0"],
				[" ", "gap"],
				[" #2 assistant", "head"],
				["   [-reasoning]", "rhead"],
				["   ~ abcdefghij", "r:0"],
				["   ~ kl", "r:1"],
				["   - ls: a.ts", "tool:0"],
				["   │ one", "out:0:0"],
				["   │ two", "out:0:1"],
				["   │ three", "out:0:2"],
				["   … 1 more", "more:0"],
				[" ", "gap"],
				[" #3 assistant", "head"],
				["   [+reasoning 1]", "rhead"],
				["   answer", "t:0"],
				["   > read", "tool:0"],
			],
			anchors: [
				{ row: 0, stop: 0, role: "user" },
				{ row: 3, stop: 1, role: "assistant" },
				{ row: 13, stop: 2, role: "assistant" },
			],
		},
		{
			name: "answers only drops steps without text and keeps stop indices",
			options: { answersOnly: true },
			rows: [
				[" #1 user", "head"],
				["   question", "t:0"],
				[" ", "gap"],
				[" #3 assistant", "head"],
				["   [+reasoning 1]", "rhead"],
				["   answer", "t:0"],
				["   > read", "tool:0"],
			],
			anchors: [
				{ row: 0, stop: 0, role: "user" },
				{ row: 3, stop: 2, role: "assistant" },
			],
		},
	];

	for (const c of cases) {
		test(c.name, () => {
			const doc = build(stops, c.options);
			expect(doc.rows.map(row => [row.text, row.part])).toEqual(c.rows);
			expect(doc.anchors).toEqual(c.anchors);
		});
	}
});

describe("layout click targets", () => {
	const cases: Array<{ name: string; row: number; want: Toggle | undefined }> = [
		{ name: "reasoning row toggles that message's reasoning", row: 4, want: { kind: "reasoning", stop: "a1" } },
		{ name: "tool row with output toggles that output", row: 5, want: { kind: "tool", stop: "a1", tool: 0 } },
		{ name: "tool row without output is not clickable", row: 10, want: undefined },
		{ name: "message text is not clickable", row: 9, want: undefined },
	];

	for (const c of cases) {
		test(c.name, () => {
			expect(build(stops).rows[c.row]?.toggle).toEqual(c.want);
		});
	}
});
