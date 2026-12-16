/** @jsxImportSource @oh-my-pi/pi-tui */
import type { ExtensionAPI, ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import { signal } from "@oh-my-pi/pi-tui";
import { truncate, wrap } from "@oh-my-pi/pi-tui/text/width";
import { type Doc, GUTTER, layout, type Style, type Toggle } from "./layout";
import { extractStops, type Stop } from "./stops";
import { anchorAt, clampTop, findMatches, KEY_ACTIONS, moveTop, nextMatch, relocate, rowForStop, typedChar } from "./view";

const COMMAND = "msgs";
const SHORTCUT = "alt+j";
const WIDGET = "message-nav";
const WHEEL_ROWS = 3;
const SEARCH_CONTEXT = 2;
const MAX_OUTPUT_LINES = 40;
const KEY_HINTS = "[ ] message  { } prompt  click ▸ to open  tab all reasoning  / search  a steps  q close";
const LIVE_EVENTS = ["message_end", "turn_end", "agent_end", "session_compact", "session_tree", "session_branch"] as const;

type CustomFactory = Parameters<ExtensionContext["ui"]["custom"]>[0];
type UiHost = Parameters<CustomFactory>[0];
type Theme = Parameters<CustomFactory>[1];
type Markdown = (text: string, width: number, options: { theme: Theme }) => string[];

interface Prefs {
	reasoningOpen: boolean;
	answersOnly: boolean;
	flippedReasoning: Set<string>;
	openTools: Set<string>;
}

interface Search {
	query: string;
	typing: boolean;
	row?: number;
}

interface ViewerOptions {
	load: () => Stop[];
	prefs: Prefs;
	markdown: Markdown | undefined;
	ui: UiHost;
	theme: Theme;
	close: () => void;
	setRefresh: (refresh: () => void) => void;
}

interface KeyEvent {
	id: string;
	kind: string;
	raw: string;
}

interface MouseEvent {
	button: string;
	action: string;
	row: number;
}

function styleFor(theme: Theme): Style {
	return {
		header: (stop, ordinal) => {
			const label = stop.role === "user" ? theme.fg("accent", theme.bold("▍ You")) : theme.fg("success", theme.bold("▍ Assistant"));
			return `${label}${theme.fg("dim", `  #${ordinal}`)}`;
		},
		reasoningHead: (count, open) =>
			theme.fg("muted", open ? "▾ reasoning · click to fold" : `▸ reasoning · ${count} ${count === 1 ? "line" : "lines"} · click to open`),
		reasoning: line => theme.fg("thinkingText", theme.italic(line)),
		tool: (label, state) => theme.fg("muted", `${state === "open" ? "▾" : state === "closed" ? "▸" : "→"} ${label}`),
		output: line => theme.fg("dim", line),
		more: count => theme.fg("dim", `… ${count} more ${count === 1 ? "line" : "lines"}`),
	};
}

function toolKey(stop: string, tool: number): string {
	return `${stop} ${tool}`;
}

function viewer({ load, prefs, markdown, ui, theme, close, setRefresh }: ViewerOptions) {
	const style = styleFor(theme);
	const revision = signal(0);
	const rendered = new Map<string, string[]>();
	let stops = load();
	let width = 0;
	let doc: Doc = { rows: [], anchors: [] };
	let top = 0;
	let unseen = 0;
	let search: Search | undefined;
	let matches: number[] = [];

	const height = () => Math.max(1, ui.size().rows - 1);
	const redraw = () => revision.update(n => n + 1);
	const isOpen = (toggle: Toggle) =>
		toggle.kind === "reasoning" ? prefs.reasoningOpen !== prefs.flippedReasoning.has(toggle.stop) : prefs.openTools.has(toolKey(toggle.stop, toggle.tool));
	const textRows = (text: string, inner: number): string[] => {
		if (!markdown) return wrap(text, inner);
		try {
			const rows = markdown(text, inner, { theme });
			return rows.length > 0 ? rows : wrap(text, inner);
		} catch {
			return wrap(text, inner);
		}
	};
	const renderText = (stop: Stop, inner: number) => {
		const key = `${stop.id} ${inner}`;
		const cached = rendered.get(key);
		if (cached) return cached;
		const rows = textRows(stop.text, inner);
		rendered.set(key, rows);
		return rows;
	};
	const relayout = () => {
		const next = layout(stops, { width, answersOnly: prefs.answersOnly, maxOutputLines: MAX_OUTPUT_LINES, isOpen, renderText, wrap, style });
		top = doc.rows.length === 0 ? rowForStop(next, stops.length - 1) : relocate(doc, top, next);
		if (search?.row !== undefined) search.row = relocate(doc, search.row, next);
		doc = next;
		matches = search && !search.typing ? findMatches(doc, search.query) : [];
	};
	const jumpMatch = (direction: 1 | -1) => {
		if (!search) return;
		const row = nextMatch(matches, search.row ?? (direction > 0 ? top - 1 : top), direction);
		if (row === undefined) return;
		search.row = row;
		top = clampTop(doc, row - SEARCH_CONTEXT, height());
	};
	const status = () => {
		if (search?.typing) return `${theme.fg("accent", theme.bold(" / "))}${search.query}▏${theme.fg("muted", "   enter find · esc cancel")}`;
		const position = doc.anchors.length === 0 ? "0/0" : `${anchorAt(doc, top) + 1}/${doc.anchors.length}`;
		const state = [`reasoning ${prefs.reasoningOpen ? "open" : "folded"}`, prefs.answersOnly ? "answers only" : "all steps"];
		if (unseen > 0) state.push(`${unseen} new ↓`);
		let hints = KEY_HINTS;
		if (search) {
			const current = search.row === undefined ? -1 : matches.indexOf(search.row);
			const count = matches.length === 0 ? "no matches" : `${current < 0 ? "–" : current + 1}/${matches.length}`;
			hints = `"${search.query}" ${count} · enter next · shift+enter prev · esc clear`;
		}
		return `${theme.fg("accent", theme.bold(` ${position} `))} ${theme.fg("muted", `${state.join(" · ")}   ${hints}`)}`;
	};
	const paint = (nextWidth: number): string[] => {
		revision();
		if (nextWidth !== width) {
			width = nextWidth;
			relayout();
		}
		const rows = height();
		top = Math.min(top, Math.max(0, doc.rows.length - 1));
		const last = doc.anchors.at(-1);
		if (last && last.row < top + rows) unseen = 0;
		const hits = new Set(matches);
		const body: string[] = [];
		for (let i = top; i < top + rows; i++) {
			const row = doc.rows[i];
			if (!row) body.push("");
			else if (hits.has(i)) body.push(theme.fg(i === search?.row ? "accent" : "warning", "▌") + row.text.slice(GUTTER.length));
			else body.push(row.text);
		}
		return [...body, status()].map(row => truncate(row, width));
	};
	const typeSearch = (key: KeyEvent): boolean => {
		if (!search || key.id === "ctrl+c") return false;
		if (key.id === "escape") search = undefined;
		else if (key.id === "backspace") search.query = [...search.query].slice(0, -1).join("");
		else if (key.id === "enter") {
			if (search.query.trim() === "") search = undefined;
			else {
				search.typing = false;
				search.row = undefined;
				matches = findMatches(doc, search.query);
				jumpMatch(1);
			}
		} else {
			const char = typedChar(key.id, key.raw);
			if (char !== undefined) search.query += char;
		}
		redraw();
		return true;
	};
	const onKey = (key: KeyEvent): boolean => {
		if (key.kind === "release") return false;
		if (search?.typing) return typeSearch(key);
		if (key.id === "/") {
			search = { query: search?.query ?? "", typing: true };
			matches = [];
		} else if (search && (key.id === "enter" || key.id === "shift+enter")) jumpMatch(key.id === "enter" ? 1 : -1);
		else if (search && key.id === "escape") {
			search = undefined;
			matches = [];
		} else {
			const action = KEY_ACTIONS.get(key.id);
			if (!action) return false;
			if (action === "close") {
				close();
				return true;
			}
			if (action === "toggleReasoning") {
				prefs.reasoningOpen = !prefs.reasoningOpen;
				prefs.flippedReasoning.clear();
				relayout();
			} else if (action === "toggleAnswersOnly") {
				prefs.answersOnly = !prefs.answersOnly;
				relayout();
			} else top = moveTop(doc, top, action, height());
		}
		redraw();
		return true;
	};
	const onMouse = (event: MouseEvent): boolean => {
		if (event.action !== "press") return false;
		if (event.button === "wheel-up" || event.button === "wheel-down") {
			top = clampTop(doc, top + (event.button === "wheel-up" ? -WHEEL_ROWS : WHEEL_ROWS), height(), top);
			redraw();
			return true;
		}
		if (event.button !== "left" || event.row >= height()) return false;
		const toggle = doc.rows[top + event.row]?.toggle;
		if (!toggle) return false;
		const set = toggle.kind === "reasoning" ? prefs.flippedReasoning : prefs.openTools;
		const key = toggle.kind === "reasoning" ? toggle.stop : toolKey(toggle.stop, toggle.tool);
		if (!set.delete(key)) set.add(key);
		relayout();
		redraw();
		return true;
	};
	setRefresh(() => {
		const previous = stops.length;
		stops = load();
		unseen += Math.max(0, stops.length - previous);
		if (width > 0) relayout();
		redraw();
	});
	return <canvas paint={paint} onKey={onKey} onMouse={onMouse} />;
}

export default async function messageNav(pi: ExtensionAPI): Promise<void> {
	const markdown = await import("@oh-my-pi/pi-tui/text/markdown/render").then(
		module => module.renderMarkdown as Markdown,
		() => undefined,
	);
	const prefs: Prefs = { reasoningOpen: false, answersOnly: false, flippedReasoning: new Set(), openTools: new Set() };
	let refresh: (() => void) | undefined;

	const show = async (ctx: ExtensionContext): Promise<void> => {
		if (refresh || ctx.mode !== "tui") return;
		const load = () => extractStops(ctx.sessionManager.getBranch());
		if (load().length === 0) {
			ctx.ui.notify("No messages to browse yet", "info");
			return;
		}
		try {
			await ctx.ui.custom<void>(
				(ui, theme, _keybindings, done) =>
					viewer({ load, prefs, markdown, ui, theme, close: () => done(), setRefresh: next => (refresh = next) }),
				{ overlay: true, fullscreen: true, mouse: "click" },
			);
		} finally {
			refresh = undefined;
		}
	};

	const mountButton = (ctx: ExtensionContext) => {
		ctx.ui.setWidget(
			WIDGET,
			() => <button text="Messages" keys={["alt", "j"]} title={`Browse messages (/${COMMAND})`} actions={{ click: "open" }} onAction={() => void show(ctx)} />,
			{ placement: "belowEditor" },
		);
	};

	pi.registerCommand(COMMAND, {
		description: "Browse messages: jump between them with reasoning folded",
		handler: async (_args, ctx) => show(ctx),
	});
	pi.registerShortcut(SHORTCUT, { description: "Browse messages", handler: ctx => show(ctx) });

	pi.on("session_start", (_event, ctx) => {
		if (ctx.mode !== "tui" || ctx.agent.kind !== "main") return;
		mountButton(ctx);
		const conflict = pi.getShortcutConflict(SHORTCUT);
		if (conflict) ctx.ui.notify(`message-nav: ${SHORTCUT} is already bound (${conflict.kind}); use /${COMMAND} or the Messages button`, "warning");
	});
	pi.on("session_switch", (_event, ctx) => {
		if (ctx.mode === "tui" && ctx.agent.kind === "main") mountButton(ctx);
	});
	for (const event of LIVE_EVENTS) pi.on(event, () => refresh?.());
}
