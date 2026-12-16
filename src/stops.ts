export type Role = "user" | "assistant";

export interface Tool {
	label: string;
	output: string;
}

export interface Stop {
	id: string;
	role: Role;
	text: string;
	reasoning: string;
	tools: Tool[];
}

const TOOL_LABEL_CHARS = 120;
const TOOL_SUMMARY_KEYS = ["i", "command", "path", "pattern", "query", "url"];

type Block = Record<string, unknown>;

function record(value: unknown): Block | undefined {
	return value && typeof value === "object" && !Array.isArray(value) ? (value as Block) : undefined;
}

function blocks(content: unknown): Block[] {
	if (typeof content === "string") return [{ type: "text", text: content }];
	if (!Array.isArray(content)) return [];
	return content.map(record).filter((block): block is Block => block !== undefined);
}

function joined(parts: Block[], type: string, field: string): string {
	return parts
		.filter(block => block.type === type && typeof block[field] === "string")
		.map(block => (block[field] as string).trim())
		.filter(text => text !== "")
		.join("\n\n");
}

function toolLabel(block: Block): string {
	const name = typeof block.name === "string" ? block.name : "tool";
	const args = record(block.arguments);
	const summary = TOOL_SUMMARY_KEYS.map(key => args?.[key]).find((value): value is string => typeof value === "string" && value.trim() !== "");
	if (!summary) return name;
	const line = `${name}: ${summary.trim().split("\n", 1)[0]}`;
	return line.length <= TOOL_LABEL_CHARS ? line : `${line.slice(0, TOOL_LABEL_CHARS - 1)}…`;
}

function messageOf(entry: unknown): Block | undefined {
	const item = record(entry);
	return item?.type === "message" ? record(item.message) : undefined;
}

function toolOutputs(entries: unknown[]): Map<string, string> {
	const outputs = new Map<string, string>();
	for (const entry of entries) {
		const message = messageOf(entry);
		if (message?.role !== "toolResult" || typeof message.toolCallId !== "string") continue;
		outputs.set(message.toolCallId, joined(blocks(message.content), "text", "text"));
	}
	return outputs;
}

export function extractStops(entries: unknown[]): Stop[] {
	const outputs = toolOutputs(entries);
	const stops: Stop[] = [];
	entries.forEach((entry, index) => {
		const message = messageOf(entry);
		const role = message?.role;
		if (role !== "user" && role !== "assistant") return;
		const entryId = record(entry)?.id;
		const id = typeof entryId === "string" ? entryId : `#${index}`;
		const parts = blocks(message?.content);
		const text = joined(parts, "text", "text");
		if (role === "user") {
			if (text !== "") stops.push({ id, role, text, reasoning: "", tools: [] });
			return;
		}
		const reasoning = joined(parts, "thinking", "thinking");
		const tools = parts
			.filter(block => block.type === "toolCall")
			.map(block => ({ label: toolLabel(block), output: typeof block.id === "string" ? (outputs.get(block.id) ?? "") : "" }));
		if (text !== "" || reasoning !== "" || tools.length > 0) stops.push({ id, role, text, reasoning, tools });
	});
	return stops;
}
