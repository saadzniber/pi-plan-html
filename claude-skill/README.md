# plan-html — Claude Code skill

A Claude Code skill that mirrors the pi `plan-html` extension: turn agent plans into commentable, beautifully designed HTML pages.

Adds `/plan`, `/plan-iterate`, `/plan-approve` slash commands.

## Install

```sh
curl -fsSL https://raw.githubusercontent.com/saadzniber/pi-plan-html/main/claude-skill/install.sh | bash
```

This:
1. Copies `SKILL.md` to `~/.claude/skills/plan-html/`
2. Copies the slash commands to `~/.claude/commands/`
3. Runs `npm install -g plan-html-cli` (the renderer)

Restart Claude Code. Done.

## Use

```
> /plan add a hello endpoint to the server
```

A browser tab opens with the rendered plan. Plan files land in `<repo-root>/.pi/plans/`.

## Commands

| Command | What it does |
|---|---|
| `/plan <prompt>` | Read-only planning mode. Claude emits `plan-json`, the CLI renders + opens HTML. |
| `/plan-iterate` | Loads `.pi/plans/feedback.md` (your inline comments), produces v2. |
| `/plan-approve` | Restores full tools, Claude executes the plan with `[DONE:<step.key>]` progress markers. |

## Interop with pi

The Claude Code skill and the pi extension write to the same `.pi/plans/` directory with the same schema. A plan started in pi can be iterated in Claude Code and vice-versa.

## License

MIT. See [`LICENSE`](../LICENSE).
