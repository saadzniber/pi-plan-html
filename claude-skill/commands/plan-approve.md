---
description: "Approve the latest plan and execute it. Switches out of planning mode — write/edit tools are restored."
---

# /plan-approve

The user has approved the latest plan. Execute it.

**Steps:**

1. Determine repo root.
2. Find the latest plan JSON: `<repo-root>/.pi/plans/*-vN.json` with the highest `N`.
3. Read it and treat each `steps[]` entry as a discrete unit of work to complete in order.
4. Planning-mode constraints are **lifted**. You may now write, edit, delete files, run migrations, install packages — whatever the plan requires.
5. As you complete each step, output a line in your reply:
   ```
   [DONE:<step.key>]
   ```
   Use the step's exact `key`. These markers are how progress is tracked.
6. After each step, run anything in `step.verification` to confirm it works before moving on.
7. When all steps are done, write a short summary (1–3 sentences) of what changed and any follow-ups.

If you hit a blocker, **stop, do not improvise**. Output what's blocking, leave the in-progress step un-DONE'd, and wait for the user.
