import { describe, expect, test } from "bun:test";
import { extractStops, type Stop } from "../src/stops";

const message = (id: string, role: string, content: unknown, extra: Record<string, unknown> = {}) => ({ type: "message", id, message: { role, content, ...extra } });
const call = (id: string, name: string, args: unknown) => ({ type: "toolCall", id, name, arguments: args });

describe("extractStops", () => {
	const longCommand = "x".repeat(200);
	const cases: Array<{ name: string; entries: unknown[]; want: Stop[] }> = [
		{
			name: "user string content becomes a stop keyed by entry id",
			entries: [message("u1", "user", "  fix the bug  ")],
			want: [{ id: "u1", role: "user", text: "fix the bug", reasoning: "", tools: [] }],
		},
		{
			name: "user message without text is skipped",
			entries: [message("u1", "user", [{ type: "image", data: "…" }])],
			want: [],
		},
		{
			name: "assistant keeps reasoning, text and tool intents apart and attaches tool output",
			entries: [
				message("a1", "assistant", [
					{ type: "thinking", thinking: "first idea" },
					{ type: "thinking", thinking: "second idea" },
					{ type: "text", text: "Done." },
					call("c1", "bash", { command: "git status", i: "Checking status" }),
				]),
				message("r1", "toolResult", [{ type: "text", text: "clean" }], { toolCallId: "c1", toolName: "bash" }),
			],
			want: [
				{ id: "a1", role: "assistant", text: "Done.", reasoning: "first idea\n\nsecond idea", tools: [{ label: "bash: Checking status", output: "clean" }] },
			],
		},
		{
			name: "tool call without a result yet has empty output",
			entries: [message("a1", "assistant", [call("c1", "read", { path: "src/a.ts" })])],
			want: [{ id: "a1", role: "assistant", text: "", reasoning: "", tools: [{ label: "read: src/a.ts", output: "" }] }],
		},
		{
			name: "tool label falls back to the bare name and clips long summaries",
			entries: [message("a1", "assistant", [call("c1", "todo", {}), call("c2", "bash", { command: `${longCommand}\nsecond line` })])],
			want: [
				{
					id: "a1",
					role: "assistant",
					text: "",
					reasoning: "",
					tools: [
						{ label: "todo", output: "" },
						{ label: `bash: ${"x".repeat(113)}…`, output: "" },
					],
				},
			],
		},
		{
			name: "entry without an id falls back to its position",
			entries: [{ type: "custom", customType: "x" }, { type: "message", message: { role: "user", content: "hi" } }],
			want: [{ id: "#1", role: "user", text: "hi", reasoning: "", tools: [] }],
		},
		{
			name: "tool results, custom entries and empty assistant turns are not stops",
			entries: [
				message("r1", "toolResult", [{ type: "text", text: "output" }], { toolCallId: "c9" }),
				{ type: "custom_message", id: "m1", customType: "x", content: "note" },
				message("a1", "assistant", [{ type: "text", text: "   " }]),
			],
			want: [],
		},
	];

	for (const c of cases) {
		test(c.name, () => {
			expect(extractStops(c.entries)).toEqual(c.want);
		});
	}
});
