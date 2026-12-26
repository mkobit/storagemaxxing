# UI inventory

## Status

This is a record for sm-nagj.1.
It describes the app on 2026-12-25 at commit dc82ce8, from `bun run screenshot -- --all` and `bun run audit:walkthrough`.
The bin inspector has no screenshot recipe, so its description comes from the code.

## Parts of the UI

| UI part          | Purpose                                              | Problem                                                                                                   |
| ---------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Header           | App actions: link, export, import, feedback, theme   | Dev Tools is visible to users. The header wraps to two rows at 1280 px when the space name is long.       |
| Space switcher   | Select a space, set the drawer count, edit, delete   | The count has no visible label. Delete is the most prominent button.                                      |
| Empty state      | Create a space or try a sample                       | An empty side panel and a full toolbar show around it.                                                    |
| Create dialog    | Enter a size and a system, or use a preset           | It asks for a system before the user sees a comparison.                                                   |
| Options tab      | Compare the systems for one space                    | It is the last tab. View Layout shows a bin list, not a layout.                                           |
| Layout tab       | Contains the constraint panel and the canvas         | It is the default tab, before the user selects a system.                                                  |
| Constraint panel | Set installation limits and bin counts, and add bins | It is a form with solver words, and it has three different jobs.                                          |
| Canvas           | Show the packed layout and its status                | The user cannot place, move, or lock a bin.                                                               |
| Canvas toolbar   | Select, pan, zoom, wireframe, optimize               | Wireframe and Optimize are 3D and solver features, which are not the current focus.                       |
| Bin inspector    | Show the SKU, footprint, and count of a bin          | It is read-only.                                                                                          |
| BOM tab          | Shopping list for all spaces, with a CSV download    | It covers all spaces, but it is next to tabs that cover one space.                                        |
| Phone tabs       | Switch between the canvas and the constraints        | It is a second row of tabs. Controls fill almost half of a 390 × 844 px screen before the drawing starts. |

## Differences from the wanted model

- There is no project level. A space is one drawer size with a count, and all copies have the same layout.
- There are no areas.
- The constraint panel offers bins from one system for each space.
- The app has an action to clear obstructions, but no action to add one. The 2D packer ignores them (sm-tdy4.4).
- Copy link shares only the active space. From the code, a browser that opens the link replaces all of its spaces and does not ask first. This is not tested.
