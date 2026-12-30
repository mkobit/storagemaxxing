# Web app guide

## Before the first edit

Search the guidance for your task before you edit markup, CSS, or client behavior. Then retrieve each guide that applies.

```bash
bun x modern-web-guidance search "<task>"
bun x modern-web-guidance retrieve "<guide-id>"
```

Do not use `npx`, also when the skill text shows it. The examples can contain `as any`, which ESLint rejects here.

## Visual checks

Capture the UI before you change it and after you change it, then read the images.

```bash
bun run screenshot -- --all               # all recipes, to .screenshots/<recipe>.png
bun run screenshot -- --recipe=<name>     # one UI state, to .screenshots/latest.png
bun run screenshot -- --list-recipes
bun run audit:walkthrough                 # desktop and mobile journey
bun run compare -- --base=origin/main     # before and after report, to .screenshots/compare/report.md
```

- The walkthrough writes images and `walkthrough-report.json` to `apps/web/.screenshots/audit/walkthrough/`.
- When the owner must decide on a visual change, run `compare` and give them the report. Do not write in its `Verdict:` lines.
- These commands build and serve the current code. Use `--url=http://localhost:5173` only for a development server that you started from the same code.
- To capture a UI state that has no recipe, add a recipe to `scripts/screenshot-recipes.ts`. Do not write a temporary browser script.
- Use a full-page capture. A capture of only the viewport can cut the canvas.
- The app shows `Loading...` until the store loads from IndexedDB. This is correct.

For a UX review, use the `ux-review` skill.

## Code

- Style components with CSS Modules and the tokens in `src/styles/tokens.css`. The app does not use Tailwind.
- Keep business logic out of components. Put it in the packages or the store.
- Add or update a test in `e2e/` for each user-facing feature. Prefer it to an isolated component test, because it checks the UI, store, and solver together.
- Journey tests (`e2e/journey-*.spec.ts`) and screenshot recipes find elements as a user does: by role and accessible name, by label, or by visible text. Do not use a test id or a CSS selector in them. `compare` runs the recipes of the new code against an older build, which can have other ids.
- When an element has no accessible name, add a correct name to the markup. Do not add a test id for it.
- Older specs still use test ids. Do not add more.
- To get an exact bin count in a test, set Min and Max to the same value. Without Max, automatic fill adds more bins.

## The new planner

- `src/planner/` is the new planner, at `/?planner`. It uses the new layer of `packages/store`, and not `useStore`. The old app in `src/ui/` stays the default until the owner decides.
- A drag, a turn, and a removal use `keepOthers`, so that only one bin moves. Show a problem and let the user correct it. Do not move a bin back.
- Set `touch-action` on the `svg` element. Chromium ignored it on a `g` element, and cancelled each drag with a finger.
- The planner is always dark, because its root element has the class `dark`.
