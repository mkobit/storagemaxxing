# Web app guide

## Visual checks

Capture the UI before you change it and after you change it, then read the images.

```bash
bun run screenshot -- --all               # all recipes, to .screenshots/<recipe>.png
bun run screenshot -- --recipe=<name>     # one UI state, to .screenshots/latest.png
bun run screenshot -- --list-recipes
bun run audit:walkthrough                 # desktop and mobile journey
```

- The walkthrough writes images and `walkthrough-report.json` to `apps/web/.screenshots/audit/walkthrough/`.
- These commands build and serve the current code. Use `--url=http://localhost:5173` only for a development server that you started from the same code.
- To capture a UI state that has no recipe, add a recipe to `scripts/screenshot-recipes.ts`. Do not write a temporary browser script.
- Use a full-page capture. A capture of only the viewport can cut the canvas.
- The app shows `Loading...` until the store loads from IndexedDB. This is correct.

For a UX review, use the `ux-review` skill.

## Code

- Style components with CSS Modules and the tokens in `src/styles/tokens.css`. The app does not use Tailwind.
- Keep business logic out of components. Put it in the packages or the store.
- Add or update a test in `e2e/` for each user-facing feature. Prefer it to an isolated component test, because it checks the UI, store, and solver together.
- To get an exact bin count in a test, set Min and Max to the same value. Without Max, automatic fill adds more bins.
- Search `modern-web-guidance` with `bun x modern-web-guidance`, not `npx`. Its examples can contain `as any`, which ESLint rejects here.
