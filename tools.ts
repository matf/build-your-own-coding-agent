// The tools of the agent. Each tool has two parts:
//  - a definition (name, description, JSON schema) that is sent to the model
//  - a handler that runs on your machine when the model calls the tool
import Anthropic from "@anthropic-ai/sdk";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const ROOT = process.cwd();
const MAX_OUTPUT = 50_000; // characters of tool output we send back to the model

export const readFile: Anthropic.Tool = {
  name: "read_file",
  description: "Read a text file. The path is relative to the working directory.",
  input_schema: {
    type: "object",
    properties: { path: { type: "string" } },
    required: ["path"],
  },
};

export const writeFile: Anthropic.Tool = {
  name: "write_file",
  description:
    "Create or overwrite a text file with the given content. Missing folders are created.",
  input_schema: {
    type: "object",
    properties: { path: { type: "string" }, content: { type: "string" } },
    required: ["path", "content"],
  },
};

export const listFiles: Anthropic.Tool = {
  name: "list_files",
  description: "List the files and folders in a directory. Folders end with a slash.",
  input_schema: {
    type: "object",
    properties: { path: { type: "string", description: "Defaults to the working directory." } },
  },
};

export const bash: Anthropic.Tool = {
  name: "bash",
  description:
    "Run a shell command in the working directory. Returns stdout, stderr and the exit code.",
  input_schema: {
    type: "object",
    properties: { command: { type: "string" } },
    required: ["command"],
  },
};

type Input = Record<string, string | undefined>;

const handlers: Record<string, (input: Input) => Promise<string>> = {
  read_file: ({ path: file }) => fs.readFile(inRoot(file), "utf8"),

  write_file: async ({ path: file, content = "" }) => {
    const target = inRoot(file);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content);
    return `Wrote ${content.length} characters to ${file}`;
  },

  list_files: async ({ path: dir = "." }) => {
    const entries = await fs.readdir(inRoot(dir), { withFileTypes: true });
    return entries.map((e) => (e.isDirectory() ? `${e.name}/` : e.name)).join("\n") || "(empty)";
  },

  bash: async ({ command }) => {
    if (!command) throw new Error("command is required");
    try {
      const { stdout, stderr } = await promisify(execFile)("bash", ["-c", command], {
        cwd: ROOT,
        timeout: 120_000,
        maxBuffer: 10_000_000,
      });
      return `${stdout}${stderr}\nexit code: 0`;
    } catch (error: any) {
      if (error.killed) throw new Error("command timed out after 120 seconds");
      return `${error.stdout ?? ""}${error.stderr ?? error.message}\nexit code: ${error.code}`;
    }
  },
};

/** Runs one tool call of the model and returns the result block for the next request. */
export async function runTool(call: Anthropic.ToolUseBlock): Promise<Anthropic.ToolResultBlockParam> {
  console.log(`[${call.name}] ${JSON.stringify(call.input)}`.slice(0, 200));
  try {
    const handler = handlers[call.name];
    if (!handler) throw new Error(`Unknown tool: ${call.name}`);
    const output = await handler(call.input as Input);
    return { type: "tool_result", tool_use_id: call.id, content: shorten(output) };
  } catch (error) {
    // The model sees the error and can react to it, e.g. fix the path and try again.
    return { type: "tool_result", tool_use_id: call.id, content: String(error), is_error: true };
  }
}

/** The file tools only work inside the working directory. (bash can go anywhere!) */
function inRoot(file = "."): string {
  const target = path.resolve(ROOT, file);
  const relative = path.relative(ROOT, target);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`${file} is outside the working directory`);
  }
  return target;
}

function shorten(output: string): string {
  if (output.length <= MAX_OUTPUT) return output;
  return `${output.slice(0, MAX_OUTPUT)}\n[output cut after ${MAX_OUTPUT} of ${output.length} characters]`;
}
