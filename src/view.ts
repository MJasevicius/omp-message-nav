import type { Doc } from "./layout";
import type { Role } from "./stops";

export type Move = "next" | "prev" | "nextPrompt" | "prevPrompt" | "lineDown" | "lineUp" | "pageDown" | "pageUp" | "top" | "bottom";
export type Action = Move | "toggleReasoning" | "toggleAnswersOnly" | "close";

const BINDINGS: Array<[Action, string[]]> = [
	["next", ["]", "n"]],
	["prev", ["[", "p"]],
	["nextPrompt", ["}", "shift+]"]],
	["prevPrompt", ["{", "shift+["]],
	["lineDown", ["down", "j"]],
	["lineUp", ["up", "k"]],
	["pageDown", ["pageDown", "space"]],
	["pageUp", ["pageUp", "b"]],
	["top", ["home", "g"]],
	["bottom", ["end", "G", "shift+g"]],
	["toggleReasoning", ["tab", "r"]],
	["toggleAnswersOnly", ["a"]],
	["close", ["escape", "q", "ctrl+n"]],
];

export const KEY_ACTIONS: ReadonlyMap<string, Action> = new Map(BINDINGS.flatMap(([action, keys]) => keys.map(key => [key, action] as const)));

export const MATCH_STEPS: ReadonlyMap<string, 1 | -1> = new Map([
	["enter", 1],
	["n", 1],
	["N", -1],
	["shift+n", -1],
]);

export function clampTop(doc: Doc, top: number, height: number, keep = 0): number {
	const max = Math.max(0, doc.anchors.at(-1)?.row ?? 0, doc.rows.length - height, Math.min(keep, doc.rows.length - 1));
	return Math.min(Math.max(0, top), max);
}

export function anchorAt(doc: Doc, top: number): number {
	return Math.max(0, doc.anchors.findLastIndex(anchor => anchor.row <= top));
}

export function rowForStop(doc: Doc, stop: number): number {
	return doc.anchors.findLast(anchor => anchor.stop <= stop)?.row ?? doc.anchors[0]?.row ?? 0;
}

function jump(doc: Doc, top: number, direction: 1 | -1, role?: Role): number {
	const anchors = role ? doc.anchors.filter(anchor => anchor.role === role) : doc.anchors;
	const target = direction > 0 ? anchors.find(anchor => anchor.row > top) : anchors.findLast(anchor => anchor.row < top);
	return target?.row ?? top;
}

function target(doc: Doc, top: number, move: Move, height: number): number {
	const page = Math.max(1, height - 1);
	switch (move) {
		case "next":
			return jump(doc, top, 1);
		case "prev":
			return jump(doc, top, -1);
		case "nextPrompt":
			return jump(doc, top, 1, "user");
		case "prevPrompt":
			return jump(doc, top, -1, "user");
		case "lineDown":
			return top + 1;
		case "lineUp":
			return top - 1;
		case "pageDown":
			return top + page;
		case "pageUp":
			return top - page;
		case "top":
			return 0;
		case "bottom":
			return Number.MAX_SAFE_INTEGER;
	}
}

export function moveTop(doc: Doc, top: number, move: Move, height: number): number {
	return clampTop(doc, target(doc, top, move, height), height, top);
}

function fallbackParts(part: string): string[] {
	if (part.startsWith("r:")) return ["rhead", "head"];
	const tool = /^(?:out|more):(\d+)/.exec(part);
	return tool ? [`tool:${tool[1]}`, "head"] : ["head"];
}

export function relocate(previous: Doc, row: number, next: Doc): number {
	const current = previous.rows[row];
	if (!current) return 0;
	const index = new Map(next.rows.map((candidate, i) => [`${candidate.stop} ${candidate.part}`, i]));
	const earlier = previous.anchors.filter(anchor => anchor.row <= row).reverse().map(anchor => `${previous.rows[anchor.row]?.stop} head`);
	const keys = [`${current.stop} ${current.part}`, ...fallbackParts(current.part).map(part => `${current.stop} ${part}`), ...earlier];
	for (const key of keys) {
		const found = index.get(key);
		if (found !== undefined) return found;
	}
	return 0;
}

export function findMatches(doc: Doc, query: string): number[] {
	const needle = query.trim().toLowerCase();
	if (needle === "") return [];
	const hits: number[] = [];
	doc.rows.forEach((row, i) => {
		if (Bun.stripANSI(row.text).toLowerCase().includes(needle)) hits.push(i);
	});
	return hits;
}

export function nextMatch(matches: number[], from: number, direction: 1 | -1): number | undefined {
	const found = direction > 0 ? matches.find(row => row > from) : matches.findLast(row => row < from);
	return found ?? (direction > 0 ? matches[0] : matches.at(-1));
}

export function typedChar(id: string, raw: string): string | undefined {
	if (id === "space") return " ";
	if ([...id].length === 1) return id;
	const shifted = /^shift\+(.)$/u.exec(id);
	if (shifted?.[1]) return shifted[1].toUpperCase();
	return raw !== "" && !/[\u0000-\u001f\u007f]/.test(raw) ? raw : undefined;
}
