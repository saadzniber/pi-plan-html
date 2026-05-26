---
name: plan-html
description: Author a structured plan-json block and render it into a commentable, beautifully designed HTML page. Use this skill whenever the user asks you to plan, design, or scope an implementation — instead of writing a markdown TODO, produce a rich HTML plan with mockups, mermaid diagrams, and inline comment threads. Triggers on /plan, /plan-iterate, /plan-approve commands.
---

# plan-html

A planning-mode skill that mirrors the pi `plan-html` extension for Claude Code. The visual output is identical: both this skill and the pi extension render through the same design system via the `plan-html-cli` renderer.

## Workflow

There are three phases. Stay in the right one.

### 1. Planning (`/plan <prompt>`)

The user wants a plan, **not** an implementation. Behave as if write/edit tools are unavailable:

- **Do not edit, write, or delete files.** Only read, search, run shell queries that don't mutate state. Treat this as a hard constraint.
- Spend the first part of the session understanding the codebase: what's there, what convention is in use, what the user is probably trying to accomplish. Use `Read`, `Bash` (read-only), `Grep`, `Glob`, and parallel `Agent`/`Explore` calls as needed.
- Once you understand the request, produce a single ```` ```plan-json ```` fenced block — no other code fences, no prose after it. The schema is below.
- Save the JSON to `<repo-root>/.pi/plans/<slug>-v1.json` so the convention matches pi. The slug is `<timestamp>-<short-name>`; example: `2026-05-26T10-15-30-add-auth-v1.json`.
- Render it: `plan-html render <repo-root>/.pi/plans/<slug>-v1.json --open`. The CLI writes `<slug>-v1.html` next to the JSON and opens it in the user's browser.
- End your turn. Wait for `/plan-iterate` or `/plan-approve`.

### 2. Iteration (`/plan-iterate`)

The user has commented on the rendered page and exported `feedback.md`:

- Read `<repo-root>/.pi/plans/feedback.md`. Comments are grouped by step title.
- Read the most recent plan JSON (`*-vN.json`, highest `N`).
- Produce a revised plan-json. **Reuse `step.key` values** wherever a step's intent is unchanged — the design system anchors comments by key, so reused keys preserve the comment thread on the new version.
- Save and render as `<slug>-v<N+1>.json` / `.html`. Open in browser.
- End your turn.

### 3. Approval (`/plan-approve`)

The user has approved the latest plan:

- Read the latest plan JSON.
- Switch to execution mode: write, edit, delete files as needed to fulfill the plan.
- After each step completes, output a line `[DONE:<step.key>]`. The pi extension's progress widget watches for these; Claude Code users see them as inline progress markers.
- Run the verification steps from each `step.verification` field as you finish them.
- When all steps are done, output a brief summary of what changed.

## plan-json schema (offline reference)

Emit **one** fenced block — and nothing else after it:

````
```plan-json
{
  "title": "Short, specific name for the plan",
  "context": "1–3 sentences. Why this work, what it changes, what success looks like.",
  "header_chips": [
    { "label": "complexity: medium", "tone": "info" },
    { "label": "blast radius: contained", "tone": "ok" }
  ],
  "steps": [
    {
      "key": "bootstrap",
      "title": "Bootstrap the extension",
      "body": "Markdown description. Lists, tables, inline `code`, **emphasis** all work.",
      "files": ["src/extension.ts", "package.json"],
      "callouts": [
        { "tone": "warn", "title": "Heads up", "body": "Check existing patterns first." }
      ],
      "code": [
        { "lang": "ts", "label": "src/extension.ts", "source": "export default function () { /* ... */ }" }
      ],
      "mockup": { "frame": "browser", "title": "app.example.com", "html": "<header>…</header>" },
      "diagram": "flowchart LR\n  A[User] --> B[Extension] --> C[Browser]",
      "verification": "How to confirm this step works."
    }
  ],
  "risks": [ "Concrete risk 1", "Concrete risk 2" ],
  "open_questions": [ "Question the user must answer" ]
}
```
````

**Rules** — strict JSON only. No comments, no trailing commas. Every field outside `title`, `context`, and `steps[].title` is optional. Omit fields that don't add value (empty mockups dilute the plan). `steps[].key` is a stable kebab-case slug — keep it consistent across iterations to preserve the comment thread.

### Component reference

- **`header_chips[]`** — top-of-page pills. `tone`: `info | ok | warn | bad | accent`. Max 4. Use for complexity, blast radius, owner, dependencies.
- **`steps[].body`** — markdown prose. Tight paragraphs, lists for sub-tasks, tables for option comparisons.
- **`steps[].files[]`** — files touched (created/edited/deleted). Don't list files only being read.
- **`steps[].callouts[]`** — annotated cards. `tone`: `note | warn | risk | ok`. Use for gotchas, ordering constraints.
- **`steps[].code[]`** — illustrative snippets, 5–20 lines. `lang` must be Prism-supported (`ts, tsx, js, json, css, html, py, rs, go, sh, sql, md, yaml, …`).
- **`steps[].mockup`** — realistic HTML UI mockup rendered in a sandboxed iframe. Object form: `{ frame, title, viewport, html, css }`. `frame`: `window` (default — macOS desktop chrome) `| browser` (URL bar) `| phone` (mobile bezel) `| none` (chrome-less card). The iframe ships with a preset stylesheet — plain semantic markup (`<header>`, `<section>`, `<button>`, `<input>`, `<table>`) already looks like a real product. Utility classes: `.row .col .spacer .muted .pill .card`. Button variants: `data-variant="primary|ghost"`. Do NOT include `<script>` tags (stripped). Use this instead of ASCII art.
- **`steps[].diagram`** — Mermaid syntax (`flowchart`, `sequenceDiagram`, `classDiagram`, `stateDiagram`, `erDiagram`, `gantt`). Use for structural changes, not when prose is clearer.
- **`steps[].verification`** — 1–2 sentences on how to confirm the step works.
- **`risks[]`** — concrete > generic. "Migration locks users table for 4–7s" beats "could be slow."
- **`open_questions[]`** — things the model can't determine from code alone.

## Comment-thread mechanics

The rendered page anchors comment threads by `step.key`. When the user comments inline and triggers `/plan-iterate`, the extension feeds their comments back grouped by step title. **Plan with that in mind**: prefer many small focused steps over one big one, so feedback can target specific decisions.

## File conventions (interop with pi)

- Plans live in `<repo-root>/.pi/plans/`.
- Filenames: `<base>-v<N>.json` + `<base>-v<N>.html`.
- Feedback exports to: `<repo-root>/.pi/plans/feedback.md`.
- pi users and Claude Code users can hand plans back and forth.
