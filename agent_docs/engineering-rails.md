# Engineering rules

`eslint.config.ts` and TypeScript enforce purity, immutability, import direction, complexity limits, and the bans on `any`, type assertions, and barrel files.
This file has only the rules that those checks do not enforce.

- Write a failing test for the domain behavior before you write production code.
- When you add a core feature, add one short journey for it in `packages/store/test/journeys/`, or extend the journey that it changes. A journey is a user story through the store and the commands, and it checks only what a user sees.
- Model the domain with branded types, discriminated unions, and explicit bounds. Do not pass plain strings or numbers for IDs and units.
- Do not change working code without a failing test or a stated requirement that justifies the change.
- When you add, rename, or remove an export in `packages/*/src`, update the `ts-exports` block in the `AGENTS.md` file of that package. Then run `bun run test`, because the check is in `packages/store/test/package-manifest.test.ts` and not in the package that you changed.
- When you add TypeScript files in a new directory, add the directory to `include` in the applicable `tsconfig.json`. If you do not, ESLint cannot parse the files.
