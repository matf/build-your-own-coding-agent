import Anthropic from "@anthropic-ai/sdk";
import { createInterface } from "node:readline/promises";
import { readFile, writeFile, listFiles, bash, runTool } from "./tools.ts";

const client = new Anthropic();
const terminal = createInterface(process.stdin, process.stdout);
terminal.on("close", () => process.exit()); // Ctrl+C or Ctrl+D quits
const messages: Anthropic.MessageParam[] = [];
const tools = [readFile, writeFile, listFiles, bash];

while (true) {
  const prompt = await terminal.question("> ");
  messages.push({ role: "user", content: prompt });

  while (true) {
    const response = await client.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      tools,
      messages,
    });
    messages.push({ role: "assistant", content: response.content });

    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of response.content) {
      if (block.type === "text") console.log(block.text);
      if (block.type === "tool_use") results.push(await runTool(block));
    }
    if (results.length === 0) break; // no tool calls: back to the prompt
    messages.push({ role: "user", content: results });
  }
}
