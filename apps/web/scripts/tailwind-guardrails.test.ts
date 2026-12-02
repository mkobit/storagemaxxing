import { describe, expect, it } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  auditTailwindCss,
  auditTailwindDirectory,
  auditTailwindSource,
  formatTailwindAuditReport,
  type TailwindViolationKind,
} from "./tailwind-guardrails";

describe("tailwind-guardrails", () => {
  describe("auditTailwindSource", () => {
    it("allows semantic @theme tokens, layout utilities, and var(--...) bracket tokens", () => {
      const source = `
        const TRANSITION =
          "transition-colors duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-standard)]";
        export function Button() {
          return (
            <button
              type="button"
              className={\`flex items-center gap-2 rounded-sm border border-border-default bg-surface-raised px-3 py-1 text-text-primary hover:bg-surface-hover \${TRANSITION}\`}
            >
              Save
            </button>
          );
        }
      `;
      const result = auditTailwindSource(source, "src/Button.tsx");
      expect(result.violations).toEqual([]);
      expect(result.classNameOccurrences).toBe(1);
      expect(result.utilityTokens).toBe(11);
    });

    it("ignores TypeScript brackets, comments, and DOM attribute selectors", () => {
      const source = `
        // bg-blue-500 w-[200px]
        /* text-slate-400 bg-[#fff] */
        export function helper(items: readonly string[]) {
          const [first] = items;
          const el = document.querySelector('[data-testid="toolbar"]');
          return { first, el, second: items[1] };
        }
      `;
      const result = auditTailwindSource(source, "src/helper.ts");
      expect(result.violations).toEqual([]);
      expect(result.classNameOccurrences).toBe(0);
      expect(result.utilityTokens).toBe(0);
    });

    it.each<{
      readonly label: string;
      readonly token: string;
      readonly expectedKind: TailwindViolationKind;
    }>([
      {
        label: "raw bg palette color",
        token: "bg-blue-500",
        expectedKind: "raw-palette-color",
      },
      {
        label: "raw text palette color",
        token: "text-slate-400",
        expectedKind: "raw-palette-color",
      },
      {
        label: "variant-prefixed raw palette color",
        token: "hover:border-red-600",
        expectedKind: "raw-palette-color",
      },
      {
        label: "raw palette color with opacity modifier",
        token: "dark:bg-zinc-950/50",
        expectedKind: "raw-palette-color",
      },
      {
        label: "arbitrary pixel width",
        token: "w-[347px]",
        expectedKind: "arbitrary-value",
      },
      {
        label: "arbitrary hex color",
        token: "bg-[#123456]",
        expectedKind: "arbitrary-value",
      },
      {
        label: "variant-prefixed arbitrary padding",
        token: "hover:p-[7px]",
        expectedKind: "arbitrary-value",
      },
      {
        label: "arbitrary CSS property syntax",
        token: "[color:red]",
        expectedKind: "arbitrary-value",
      },
    ])("rejects $label ($token)", ({ token, expectedKind }) => {
      const source = [
        "export function Bad() {",
        `  return <div className="flex ${token}" />;`,
        "}",
      ].join("\n");

      const result = auditTailwindSource(source, "src/Bad.tsx");
      expect(result.violations).toHaveLength(1);
      expect(result.violations[0]).toMatchObject({
        file: "src/Bad.tsx",
        line: 2,
        kind: expectedKind,
        token,
      });
    });

    it("counts className occurrences and utility tokens across quote styles", () => {
      const source = `
        export const Demo = () => (
          <div className="flex gap-2">
            <span className='text-sm font-medium' />
            <p className={\`mt-1 text-text-secondary\`} />
          </div>
        );
      `;
      const result = auditTailwindSource(source, "src/Demo.tsx");
      expect(result.violations).toEqual([]);
      expect(result.classNameOccurrences).toBe(3);
      expect(result.utilityTokens).toBe(6);
    });
  });

  describe("auditTailwindDirectory and formatTailwindAuditReport", () => {
    it("scans non-test .ts/.tsx files, excludes .test files, and summarizes usage", () => {
      const tempRoot = mkdtempSync(join(tmpdir(), "tailwind-guardrails-"));
      try {
        const srcDir = join(tempRoot, "src");
        mkdirSync(join(srcDir, "nested"), { recursive: true });

        writeFileSync(
          join(srcDir, "Clean.tsx"),
          'export const Clean = () => <div className="flex gap-2" />;',
        );
        writeFileSync(
          join(srcDir, "nested", "Bad.tsx"),
          'export const Bad = () => <div className="bg-blue-500 w-[99px]" />;',
        );
        writeFileSync(
          join(srcDir, "nested", "Bad.test.tsx"),
          'export const fixture = "text-red-500 p-[12px]";',
        );

        const summary = auditTailwindDirectory(srcDir, { rootDir: tempRoot });
        expect(summary.scannedFiles).toBe(2);
        expect(summary.filesWithTailwindUsage).toBe(2);
        expect(summary.totalClassNameOccurrences).toBe(2);
        expect(summary.totalUtilityTokens).toBe(4);
        expect(summary.passed).toBe(false);
        expect(summary.violations.map((v) => v.token)).toEqual([
          "bg-blue-500",
          "w-[99px]",
        ]);
        expect(
          summary.violations.every((v) => v.file === "src/nested/Bad.tsx"),
        ).toBe(true);

        const formatted = formatTailwindAuditReport(summary);
        expect(formatted).toContain(
          "Tailwind guardrails: FAIL (2 violation(s))",
        );
        expect(formatted).toContain(
          "Remaining Tailwind usage: 2/2 files, 2 className attributes, 4 utility tokens",
        );
        expect(formatted).toContain(
          "src/nested/Bad.tsx:1 [raw-palette-color] bg-blue-500",
        );
        expect(formatted).toContain(
          "src/nested/Bad.tsx:1 [arbitrary-value] w-[99px]",
        );
      } finally {
        rmSync(tempRoot, { recursive: true, force: true });
      }
    });

    it('rejects @import "tailwindcss" and @theme in CSS files while ignoring comments', () => {
      const css = [
        '/* Comment mentioning @import "tailwindcss" and @theme */',
        '@import "tailwindcss";',
        "@theme inline {",
        "  --color-x: red;",
        "}",
      ].join("\n");

      const violations = auditTailwindCss(css, "src/index.css");
      expect(violations).toHaveLength(2);
      expect(violations[0]).toMatchObject({
        file: "src/index.css",
        line: 2,
        kind: "tailwind-import",
      });
      expect(violations[1]).toMatchObject({
        file: "src/index.css",
        line: 3,
        kind: "tailwind-import",
        token: "@theme",
      });
    });
  });
});
