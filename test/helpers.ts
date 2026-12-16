import { type Doc, layout, type Style, type Toggle } from "../src/layout";
import type { Stop } from "../src/stops";

export const style: Style = {
	header: (stop, ordinal) => `#${ordinal} ${stop.role}`,
	reasoningHead: (count, open) => (open ? "[-reasoning]" : `[+reasoning ${count}]`),
	reasoning: line => `~ ${line}`,
	tool: (label, state) => `${state === "open" ? "-" : state === "closed" ? "+" : ">"} ${label}`,
	output: line => line,
	more: count => `… ${count} more`,
};

export const wrap = (text: string, width: number) =>
	text.split("\n").flatMap(line => (line.length === 0 ? [""] : (line.match(new RegExp(`.{1,${width}}`, "g")) ?? [])));

export interface DocOptions {
	width?: number;
	answersOnly?: boolean;
	maxOutputLines?: number;
	open?: string[];
}

export function toggleId(toggle: Toggle): string {
	return toggle.kind === "reasoning" ? `${toggle.stop}:reasoning` : `${toggle.stop}:tool:${toggle.tool}`;
}

export function build(stops: Stop[], options: DocOptions = {}): Doc {
	const open = new Set(options.open ?? []);
	return layout(stops, {
		width: options.width ?? 13,
		answersOnly: options.answersOnly ?? false,
		maxOutputLines: options.maxOutputLines ?? 3,
		isOpen: toggle => open.has(toggleId(toggle)),
		renderText: (stop, width) => wrap(stop.text, width),
		wrap,
		style,
	});
}
