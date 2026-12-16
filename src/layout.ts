import type { Role, Stop } from "./stops";

export type Toggle = { kind: "reasoning"; stop: string } | { kind: "tool"; stop: string; tool: number };

export type ToolState = "none" | "closed" | "open";

export interface Row {
	text: string;
	stop: string;
	part: string;
	toggle?: Toggle;
}

export interface Anchor {
	row: number;
	stop: number;
	role: Role;
}

export interface Doc {
	rows: Row[];
	anchors: Anchor[];
}

export interface Style {
	header(stop: Stop, ordinal: number): string;
	reasoningHead(lineCount: number, open: boolean): string;
	reasoning(line: string): string;
	tool(label: string, state: ToolState): string;
	output(line: string): string;
	more(lineCount: number): string;
}

export interface LayoutOptions {
	width: number;
	answersOnly: boolean;
	maxOutputLines: number;
	isOpen: (toggle: Toggle) => boolean;
	renderText: (stop: Stop, width: number) => string[];
	wrap: (text: string, width: number) => string[];
	style: Style;
}

export const GUTTER = " ";
const INDENT = "  ";
const OUTPUT_PREFIX = "│ ";

export function layout(stops: Stop[], options: LayoutOptions): Doc {
	const { style, wrap } = options;
	const inner = Math.max(1, options.width - GUTTER.length - INDENT.length);
	const rows: Row[] = [];
	const anchors: Anchor[] = [];
	stops.forEach((stop, index) => {
		if (options.answersOnly && stop.role === "assistant" && stop.text === "") return;
		const push = (text: string, part: string, toggle?: Toggle) => rows.push({ text: GUTTER + text, stop: stop.id, part, ...(toggle && { toggle }) });
		const body = (lines: string[], part: string) => lines.forEach((line, n) => push(INDENT + line, `${part}:${n}`));
		if (rows.length > 0) push("", "gap");
		anchors.push({ row: rows.length, stop: index, role: stop.role });
		push(style.header(stop, index + 1), "head");
		if (stop.reasoning !== "") {
			const toggle: Toggle = { kind: "reasoning", stop: stop.id };
			const open = options.isOpen(toggle);
			const lines = wrap(stop.reasoning, inner);
			push(INDENT + style.reasoningHead(lines.length, open), "rhead", toggle);
			if (open) body(lines.map(line => style.reasoning(line)), "r");
		}
		if (stop.text !== "") body(options.renderText(stop, inner), "t");
		stop.tools.forEach((tool, i) => {
			const toggle: Toggle = { kind: "tool", stop: stop.id, tool: i };
			const label = wrap(tool.label, inner)[0] ?? "";
			if (tool.output === "") {
				push(INDENT + style.tool(label, "none"), `tool:${i}`);
				return;
			}
			const open = options.isOpen(toggle);
			push(INDENT + style.tool(label, open ? "open" : "closed"), `tool:${i}`, toggle);
			if (!open) return;
			const lines = wrap(tool.output, Math.max(1, inner - OUTPUT_PREFIX.length));
			body(lines.slice(0, options.maxOutputLines).map(line => style.output(OUTPUT_PREFIX + line)), `out:${i}`);
			const hidden = lines.length - options.maxOutputLines;
			if (hidden > 0) push(INDENT + style.more(hidden), `more:${i}`);
		});
	});
	return { rows, anchors };
}
