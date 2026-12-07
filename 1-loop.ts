import Anthropic from "@anthropic-ai/sdk";
import { createInterface } from "node:readline/promises";

const client = new Anthropic();
const terminal = createInterface(process.stdin, process.stdout);
terminal.on("close", () => process.exit()); // Ctrl+C or Ctrl+D quits
const messages: Anthropic.MessageParam[] = [];

while (true) {
  const prompt = await terminal.question("> ");
  messages.push({ role: "user", content: prompt });

  const response = await client.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    messages,
  });
  messages.push({ role: "assistant", content: response.content });

  for (const block of response.content) {
    if (block.type === "text") console.log(block.text);
  }
}
