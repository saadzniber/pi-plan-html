---
description: "Revise the latest plan based on the user's comments in .pi/plans/feedback.md. Produces the next version."
---

# /plan-iterate

Read the user's inline comments and produce the next version of the plan.

**Steps:**

1. Determine repo root.
2. Read `<repo-root>/.pi/plans/feedback.md`. If missing, tell the user "no feedback file found — comment in the rendered page and save, then run `/plan-iterate` again." End the turn.
3. Find the latest plan JSON: `<repo-root>/.pi/plans/*-vN.json` with the highest `N` (and matching `base` prefix).
4. Read both the latest JSON and the feedback. Comments are grouped by step title.
5. Produce a revised plan-json. **Reuse `step.key` values** wherever the step's intent is unchanged so comment threads persist across versions. Add new steps with new keys; remove obsolete ones cleanly.
6. Save as `<base>-v<N+1>.json` (same `<base>` as the previous version).
7. Render and open:
   ```sh
   plan-html render <repo-root>/.pi/plans/<base>-v<N+1>.json --open
   ```
8. Constraints from `/plan` still apply: **no file edits, no state-mutating commands.**
9. End with one short sentence naming the new version file.
