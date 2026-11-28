---
name: ux-review
description: Conduct structured UX critique and human-in-the-loop review of the web app using walkthrough captures, user journeys, and modern web guidance.
---

# UX review

Run a 4-step UX review against captured UI states, `docs/user-journeys.md`, and `modern-web-guidance`, pausing for human critique before filing rework beads.

## Workflow

### 1. Capture

Run the walkthrough audit to capture desktop (`1280x800`) and mobile (`390x844`) states plus `walkthrough-report.json`:

```bash
bun run --cwd apps/web audit:ui -- --walkthrough
```

To target a live preview URL on the host instead of building locally, pass `--url=<preview-url>`:

```bash
bun run --cwd apps/web audit:ui -- --walkthrough --url=<preview-url>
```

For targeted component or state captures, run `screenshot`:

```bash
bun run --cwd apps/web screenshot --all
bun run --cwd apps/web screenshot -- --recipe=<name>
```

Outputs:

- Walkthrough PNGs: `apps/web/.screenshots/audit/walkthrough/{desktop,mobile}/*.png` (`01-empty-state` through `07-options-tab`)
- Walkthrough report: `apps/web/.screenshots/audit/walkthrough/walkthrough-report.json` (`confusionFindings`, `axeViolations`, `consoleErrors`, `pageErrors`, `horizontalOverflow`)
- Recipe PNGs: `.screenshots/<recipe>.png` (`--all`) or `.screenshots/latest.png` (single recipe)

### 2. Inspect and critique

Review the numbered PNGs and `walkthrough-report.json` against:

- `docs/user-journeys.md` (Space planner role, traits, and the 5 core journeys)
- `bun x modern-web-guidance search "<query>"` and `bun x modern-web-guidance retrieve "<id>"` for relevant UI, layout, form, or accessibility patterns

Evaluate each screen using this rubric:

- **Confusion and flow friction**: Unclear next actions, missing feedback, dead ends, or `confusionFindings` (`zero-size-control`, `clipped-control`, `squished-main-pane`, `blank-canvas`).
- **Visual hierarchy**: Primary action prominence, grouping, scannability, and canvas-to-controls balance.
- **Design tokens and styling**: Consistency of spacing, typography, color contrast, and theme tokens.
- **Accessibility**: `axeViolations`, `consoleErrors`, `pageErrors`, keyboard focus visibility, and semantic labels.
- **Desktop vs mobile layout**: `horizontalOverflow`, responsive wrapping, touch target sizing, and sidebar/canvas ergonomics at `1280x800` vs `390x844`.

### 3. Human-in-the-loop (HITL) checkpoint

Present the key screenshots, `confusionFindings`, and proposed findings to the user.
Pause for human critique, priority adjustments, and scope decisions before creating or modifying UI rework beads.

### 4. Record findings

After human alignment, record approved work following `agent_docs/beads-workflow.md` and `agent_docs/operational-loop.md`:

- Create scoped, single-PR beads with `--acceptance`, `--validate`, a single `scope:` label, and `--deps discovered-from:<parent>` where applicable:

```bash
bd create "<title>" --description="<details>" -t <bug|task|feature> -p <0-4> -l scope:apps/web --validate --acceptance "<runnable command or observable condition>" --deps discovered-from:<parent-id>
```

- Keep targeted fixes strictly within the approved bead scope.
