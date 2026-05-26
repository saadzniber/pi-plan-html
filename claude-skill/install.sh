#!/usr/bin/env bash
# Install the plan-html Claude Code skill + slash commands.
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/saadzniber/pi-plan-html/main/claude-skill/install.sh | bash
#
# Or, from a local checkout:
#   ./claude-skill/install.sh
#
# Idempotent: re-running upgrades to the latest files.

set -euo pipefail

REPO_URL="https://raw.githubusercontent.com/saadzniber/pi-plan-html/main/claude-skill"
CLAUDE_DIR="${HOME}/.claude"
SKILLS_DIR="${CLAUDE_DIR}/skills/plan-html"
COMMANDS_DIR="${CLAUDE_DIR}/commands"

# ---- 0. Sanity ----
command -v curl >/dev/null 2>&1 || { echo "install: curl is required" >&2; exit 1; }

# ---- 1. Detect run context: local checkout vs. piped install ----
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || true)"
if [[ -n "$SCRIPT_DIR" && -f "$SCRIPT_DIR/SKILL.md" ]]; then
  LOCAL=1
else
  LOCAL=0
fi

fetch() {
  local rel="$1" dst="$2"
  if [[ "$LOCAL" == "1" ]]; then
    cp "$SCRIPT_DIR/$rel" "$dst"
  else
    curl -fsSL "$REPO_URL/$rel" -o "$dst"
  fi
}

# ---- 2. Create dirs ----
mkdir -p "$SKILLS_DIR" "$COMMANDS_DIR"

# ---- 3. Install skill + commands ----
echo "→ installing skill to $SKILLS_DIR"
fetch "SKILL.md" "$SKILLS_DIR/SKILL.md"

echo "→ installing slash commands to $COMMANDS_DIR"
fetch "commands/plan.md"         "$COMMANDS_DIR/plan.md"
fetch "commands/plan-iterate.md" "$COMMANDS_DIR/plan-iterate.md"
fetch "commands/plan-approve.md" "$COMMANDS_DIR/plan-approve.md"

# ---- 4. Install renderer CLI ----
if command -v plan-html >/dev/null 2>&1; then
  echo "→ plan-html-cli already installed ($(plan-html --version 2>/dev/null || echo '?'))"
else
  if command -v npm >/dev/null 2>&1; then
    echo "→ installing plan-html-cli globally via npm"
    npm install -g plan-html-cli
  else
    echo "⚠ npm not found. Install Node.js, then run: npm install -g plan-html-cli" >&2
  fi
fi

# ---- 5. Done ----
cat <<EOF

✓ plan-html installed.

Restart Claude Code, then try:
  /plan add a hello endpoint to the server

Commands:
  /plan <prompt>     start planning
  /plan-iterate      revise from .pi/plans/feedback.md
  /plan-approve      execute the latest plan

Uninstall:
  rm -rf "$SKILLS_DIR"
  rm -f "$COMMANDS_DIR/plan.md" "$COMMANDS_DIR/plan-iterate.md" "$COMMANDS_DIR/plan-approve.md"
  npm uninstall -g plan-html-cli
EOF
