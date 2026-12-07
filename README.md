# Build your own coding agent

A coding agent is a loop around an LLM, plus a few tools. This repo builds one in three
small steps, in about 30 lines of TypeScript. Each step is one file you can run.

| Step | File | What it adds |
|---|---|---|
| 1 | [`1-loop.ts`](1-loop.ts) | The loop: prompt, LLM call, output, back to the prompt. A chat. |
| 2 | [`2-file-tools.ts`](2-file-tools.ts) | Tools to read, write and list files. Now it can change code. |
| 3 | [`3-bash.ts`](3-bash.ts) | A bash tool. Now it can run the tests, use git, install packages. |

The tools themselves are in [`tools.ts`](tools.ts). The step files only import them, so the
loop stays readable.

## Run it

You need Node.js 22.18 or newer (it runs TypeScript directly) and an
[Anthropic API key](https://platform.claude.com/).

```bash
git clone https://github.com/matf/build-your-own-coding-agent.git
cd build-your-own-coding-agent
npm install

# Paste the key at the prompt. It is not shown and does not end up in your shell history.
printf "Anthropic API key: " && read -rs ANTHROPIC_API_KEY && export ANTHROPIC_API_KEY

npm run step1
npm run step2
npm run step3
```

The agent works in the directory you start it from. To try it on another project:

```bash
cd ~/my-project
node ~/build-your-own-coding-agent/3-bash.ts
```

Quit with Ctrl+C or Ctrl+D.

> [!WARNING]
> Step 3 runs every shell command the model asks for, without asking you first.
> Start it in a container, a VM or a throwaway directory, not on a machine you care about.

## Step 1: the loop

![Step 1](images/step-1-loop.png)

Read a prompt, send the whole conversation to the LLM, print the answer, repeat. The model
has no memory between calls, so the `messages` array is its memory: every prompt and every
answer is appended, and everything is sent again each time.

## Step 2: file tools

![Step 2](images/step-2-file-tools.png)

A tool is a name, a description and a JSON schema for its input. The definitions go along
with every request. The model cannot run anything itself. It can only answer with "please
call `read_file` with this path". The agent runs the call and appends the result to the
conversation. Then it calls the model again.

That is the second, inner loop: it keeps going until the model answers without a tool call.
Only then you get the prompt back.

## Step 3: bash

![Step 3](images/step-3-bash.png)

One more import, one more entry in the list. The loop does not change. But now the agent
can run the tests, read the error and fix the code until they pass.

## What is missing

A lot, on purpose. For example:

- Permissions: asking before a file is overwritten or a command runs
- A system prompt and project instructions (`AGENTS.md`)
- Streaming, so the answer appears while it is written
- Context management: the conversation grows with every turn until it no longer fits
- Error handling for the API (rate limits, refusals, cut-off answers)
- An edit tool that changes a part of a file instead of rewriting all of it

None of it changes the idea. It is still a loop around an LLM, plus tools.

## License

MIT
