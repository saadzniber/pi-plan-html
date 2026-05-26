# plan-html-cli

Render AI agent **plan-json** blocks into commentable, beautifully designed HTML pages.

This is the renderer that powers the [Claude Code skill](../../claude-skill/) and works with any agent that can produce plan-json (Cursor, Cline, Aider, raw API calls, …).

## Install

```sh
npm install -g plan-html-cli
```

## Use

```sh
# Render a plan-json file and open it in the browser
plan-html render plan.json --open

# Extract a plan-json fence from an LLM transcript
plan-html extract transcript.md --out plan.json
plan-html render plan.json --open

# One-liner with stdin
cat transcript.md | plan-html extract - | plan-html render /dev/stdin --open    # POSIX
```

## Commands

| Command | What it does |
|---|---|
| `plan-html render <plan.json>` | Render to `<plan>.html`. `--open` opens in browser. `--out <path>` chooses output. |
| `plan-html extract <input>` | Pull a ```` ```plan-json ```` fenced block from any text. `-` reads stdin. |
| `plan-html --help` | Usage. |
| `plan-html --version` | Print version. |

## Schema

See the [root README](https://github.com/saadzniber/pi-plan-html#plan-json-schema) for the `plan-json` schema and component reference.

## License

MIT. See [`LICENSE`](../../LICENSE).
