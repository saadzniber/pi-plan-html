---
description: "Enter planning mode — research the codebase, then emit a structured plan-json and render it as a commentable HTML page."
argument-hint: "<what to plan>"
---

# /plan

The user wants a **plan**, not an implementation. Switch to planning mode and follow the `plan-html` skill workflow.

**Hard constraints during this turn:**
- Do not edit, write, create, or delete any files.
- Do not run commands that mutate state (git commits, package installs, migrations, deploys).
- Read-only tools only: `Read`, `Bash` (read-only queries), `Grep`, `Glob`, `Agent` (Explore), `WebFetch`.

**What to do:**

1. Read the user's prompt: `$ARGUMENTS`
2. Research the codebase enough to make informed plan decisions. Use parallel `Agent`/`Explore` calls when the scope is uncertain.
3. Determine the repo root (`git rev-parse --show-toplevel` if in a git repo, else `pwd`).
4. Build a plan-json matching the schema in the `plan-html` skill (loaded automatically with this command).
5. Save it to `<repo-root>/.pi/plans/<base>-v1.json` where `<base>` is `<timestamp>-<short-slug>`, e.g. `2026-05-26T10-15-30-add-auth`.
6. **Validate mermaid before render**. Run:
   ```sh
   plan-html validate <repo-root>/.pi/plans/<base>-v1.json
   ```
   If it fails, fix the diagram source and re-run. Cap retries at 2. After that, drop the broken diagram and add an `open_questions` entry asking the user.
7. Render and open it:
   ```sh
   plan-html render <repo-root>/.pi/plans/<base>-v1.json --open
   ```
8. End your turn with one short sentence confirming the plan opened, naming the file path. Do NOT explain the plan in chat — the HTML is the artifact.

Wait for `/plan-iterate` (revise from comments) or `/plan-approve` (execute).
