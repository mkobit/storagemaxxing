import { readdirSync, readFileSync, statSync } from "node:fs";
import { relative, resolve } from "node:path";

export type TailwindViolationKind =
  "raw-palette-color" | "arbitrary-value" | "tailwind-import";

export type TailwindViolation = {
  readonly file: string;
  readonly line: number;
  readonly kind: TailwindViolationKind;
  readonly token: string;
  readonly message: string;
};

type TailwindFileUsage = {
  readonly file: string;
  readonly classNameOccurrences: number;
  readonly utilityTokens: number;
};

export type TailwindAuditSummary = {
  readonly scannedFiles: number;
  readonly filesWithTailwindUsage: number;
  readonly totalClassNameOccurrences: number;
  readonly totalUtilityTokens: number;
  readonly files: readonly TailwindFileUsage[];
  readonly violations: readonly TailwindViolation[];
  readonly passed: boolean;
};

export type TailwindDirectoryOptions = {
  readonly rootDir?: string;
};

type ExtractedString = {
  readonly text: string;
  readonly startLine: number;
};

const RAW_PALETTE_COLOR_RE =
  /^(?:[a-z0-9-]+:)*(bg|text|border|ring|fill|stroke|divide|accent|caret|outline|shadow|from|via|to|decoration|placeholder)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(?:50|100|200|300|400|500|600|700|800|900|950)(?:\/\d+)?$/;

const ARBITRARY_UTILITY_RE = /^(?:[a-z0-9-]+:)*[a-z][a-z0-9-]*-\[([^\]]+)\]$/;

const ARBITRARY_PROPERTY_RE = /^(?:[a-z0-9-]+:)*\[[a-z-]+:[^\]]+\]$/;

const ALLOWED_VAR_TOKEN_RE = /^var\(--[a-zA-Z0-9_-]+\)$/;

const CLASS_NAME_ATTR_RE = /\bclassName\s*=/g;

const CLASS_NAME_STRING_RE =
  /\bclassName\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*`([^`]*)`\s*\})/g;

function extractStringsFromSource(source: string): readonly ExtractedString[] {
  const results: ExtractedString[] = [];
  const len = source.length;
  let i = 0;
  let line = 1;

  const advance = (ch: string): void => {
    if (ch === "\n") {
      line += 1;
    }
  };

  while (i < len) {
    const ch = source[i]!;
    const next = source[i + 1];

    // Line comment
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < len && source[i] !== "\n") {
        i += 1;
      }
      continue;
    }

    // Block comment
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < len && !(source[i] === "*" && source[i + 1] === "/")) {
        advance(source[i]!);
        i += 1;
      }
      i += 2;
      continue;
    }

    // Single or double quoted string
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const startLine = line;
      i += 1;
      let buf = "";
      while (i < len && source[i] !== quote) {
        const c = source[i]!;
        if (c === "\\") {
          buf += c;
          i += 1;
          if (i < len) {
            advance(source[i]!);
            buf += source[i]!;
            i += 1;
          }
          continue;
        }
        advance(c);
        buf += c;
        i += 1;
      }
      i += 1;
      results.push({ text: buf, startLine });
      continue;
    }

    // Template literal
    if (ch === "`") {
      let startLine = line;
      i += 1;
      let buf = "";
      while (i < len && source[i] !== "`") {
        const c = source[i]!;
        if (c === "\\") {
          buf += c;
          i += 1;
          if (i < len) {
            advance(source[i]!);
            buf += source[i]!;
            i += 1;
          }
          continue;
        }
        if (c === "$" && source[i + 1] === "{") {
          if (buf.length > 0) {
            results.push({ text: buf, startLine });
            buf = "";
          }
          i += 2;
          let depth = 1;
          while (i < len && depth > 0) {
            const inner = source[i]!;
            if (inner === "{") depth += 1;
            else if (inner === "}") depth -= 1;
            advance(inner);
            i += 1;
          }
          startLine = line;
          continue;
        }
        advance(c);
        buf += c;
        i += 1;
      }
      if (buf.length > 0) {
        results.push({ text: buf, startLine });
      }
      i += 1;
      continue;
    }

    advance(ch);
    i += 1;
  }

  return results;
}

function checkToken(
  token: string,
  file: string,
  line: number,
): TailwindViolation | null {
  if (RAW_PALETTE_COLOR_RE.test(token)) {
    return {
      file,
      line,
      kind: "raw-palette-color",
      token,
      message: `Raw Tailwind palette color "${token}" is disallowed; use semantic @theme tokens instead`,
    };
  }

  const arbitraryMatch = ARBITRARY_UTILITY_RE.exec(token);
  if (arbitraryMatch) {
    const inner = arbitraryMatch[1] ?? "";
    if (!ALLOWED_VAR_TOKEN_RE.test(inner)) {
      return {
        file,
        line,
        kind: "arbitrary-value",
        token,
        message: `Arbitrary Tailwind bracket value "${token}" is disallowed; use design tokens or CSS classes instead`,
      };
    }
    return null;
  }

  if (ARBITRARY_PROPERTY_RE.test(token)) {
    return {
      file,
      line,
      kind: "arbitrary-value",
      token,
      message: `Arbitrary Tailwind property "${token}" is disallowed; use design tokens or CSS classes instead`,
    };
  }

  return null;
}

function countClassNameUsage(source: string): {
  readonly classNameOccurrences: number;
  readonly utilityTokens: number;
} {
  const attrMatches = source.match(CLASS_NAME_ATTR_RE);
  const classNameOccurrences = attrMatches ? attrMatches.length : 0;

  let utilityTokens = 0;
  CLASS_NAME_STRING_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = CLASS_NAME_STRING_RE.exec(source)) !== null) {
    const raw = match[1] ?? match[2] ?? match[3] ?? "";
    const cleaned = raw.replace(/\$\{[^}]*\}/g, " ");
    const tokens = cleaned
      .trim()
      .split(/\s+/)
      .filter((t) => t.length > 0);
    utilityTokens += tokens.length;
  }

  return { classNameOccurrences, utilityTokens };
}

/**
 * Audits a single TypeScript/TSX source string for disallowed Tailwind classes
 * and counts remaining `className` utility usage.
 */
export function auditTailwindSource(
  source: string,
  file: string,
): {
  readonly violations: readonly TailwindViolation[];
  readonly classNameOccurrences: number;
  readonly utilityTokens: number;
} {
  const violations: TailwindViolation[] = [];
  const extracted = extractStringsFromSource(source);

  for (const chunk of extracted) {
    const lines = chunk.text.split("\n");
    for (let offset = 0; offset < lines.length; offset += 1) {
      const lineText = lines[offset]!;
      const tokens = lineText
        .trim()
        .split(/\s+/)
        .filter((t) => t.length > 0);
      for (const token of tokens) {
        const violation = checkToken(token, file, chunk.startLine + offset);
        if (violation !== null) {
          violations.push(violation);
        }
      }
    }
  }

  const { classNameOccurrences, utilityTokens } = countClassNameUsage(source);
  return { violations, classNameOccurrences, utilityTokens };
}

const TAILWIND_CSS_IMPORT_RE = /^\s*@import\s+["']tailwindcss(?:\/[^"']*)?["']/;
const TAILWIND_CSS_THEME_RE = /^\s*@theme\b/;

function stripCssBlockCommentsPreservingLines(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, (match) =>
    match.replace(/[^\n]/g, " "),
  );
}

/**
 * Audits a CSS source string for disallowed Tailwind directives (`@import "tailwindcss"`, `@theme`).
 */
export function auditTailwindCss(
  source: string,
  file: string,
): readonly TailwindViolation[] {
  const violations: TailwindViolation[] = [];
  const stripped = stripCssBlockCommentsPreservingLines(source);
  const lines = stripped.split("\n");

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineText = lines[idx]!;
    const lineNumber = idx + 1;
    if (TAILWIND_CSS_IMPORT_RE.test(lineText)) {
      violations.push({
        file,
        line: lineNumber,
        kind: "tailwind-import",
        token: lineText.trim(),
        message:
          'Tailwind CSS "@import" is disallowed; use native CSS tokens and CSS Modules instead',
      });
    } else if (TAILWIND_CSS_THEME_RE.test(lineText)) {
      violations.push({
        file,
        line: lineNumber,
        kind: "tailwind-import",
        token: "@theme",
        message:
          'Tailwind "@theme" directive is disallowed; use native CSS custom properties in tokens.css instead',
      });
    }
  }

  return violations;
}

function collectFiles(dir: string): {
  readonly sourceFiles: readonly string[];
  readonly cssFiles: readonly string[];
} {
  const entries = readdirSync(dir).sort();
  const sourceFiles: string[] = [];
  const cssFiles: string[] = [];

  for (const entry of entries) {
    if (entry === "node_modules" || entry.startsWith(".")) {
      continue;
    }
    const fullPath = resolve(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      const nested = collectFiles(fullPath);
      sourceFiles.push(...nested.sourceFiles);
      cssFiles.push(...nested.cssFiles);
      continue;
    }
    if (entry.endsWith(".css")) {
      cssFiles.push(fullPath);
      continue;
    }
    if (
      (entry.endsWith(".ts") || entry.endsWith(".tsx")) &&
      !entry.endsWith(".test.ts") &&
      !entry.endsWith(".test.tsx") &&
      !entry.endsWith(".spec.ts") &&
      !entry.endsWith(".spec.tsx")
    ) {
      sourceFiles.push(fullPath);
    }
  }

  return { sourceFiles, cssFiles };
}

/**
 * Recursively scans a source directory for Tailwind guardrail violations and
 * summarizes remaining Tailwind utility usage across all non-test `.ts`/`.tsx` and `.css` files.
 */
export function auditTailwindDirectory(
  srcDir: string,
  options: TailwindDirectoryOptions = {},
): TailwindAuditSummary {
  const rootDir = options.rootDir ?? srcDir;
  const { sourceFiles, cssFiles } = collectFiles(srcDir);
  const violations: TailwindViolation[] = [];
  const files: TailwindFileUsage[] = [];
  let totalClassNameOccurrences = 0;
  let totalUtilityTokens = 0;

  for (const fullPath of sourceFiles) {
    const relPath = relative(rootDir, fullPath).replace(/\\/g, "/");
    const source = readFileSync(fullPath, "utf8");
    const result = auditTailwindSource(source, relPath);
    violations.push(...result.violations);

    if (result.classNameOccurrences > 0) {
      files.push({
        file: relPath,
        classNameOccurrences: result.classNameOccurrences,
        utilityTokens: result.utilityTokens,
      });
      totalClassNameOccurrences += result.classNameOccurrences;
      totalUtilityTokens += result.utilityTokens;
    }
  }

  for (const fullPath of cssFiles) {
    const relPath = relative(rootDir, fullPath).replace(/\\/g, "/");
    const source = readFileSync(fullPath, "utf8");
    violations.push(...auditTailwindCss(source, relPath));
  }

  return {
    scannedFiles: sourceFiles.length + cssFiles.length,
    filesWithTailwindUsage: files.length,
    totalClassNameOccurrences,
    totalUtilityTokens,
    files,
    violations,
    passed: violations.length === 0,
  };
}

/**
 * Formats a human-readable summary of Tailwind guardrail violations and remaining usage.
 */
export function formatTailwindAuditReport(
  summary: TailwindAuditSummary,
): string {
  const lines = [
    `Tailwind guardrails: ${summary.passed ? "PASS" : "FAIL"} (${summary.violations.length} violation(s))`,
    `Remaining Tailwind usage: ${summary.filesWithTailwindUsage}/${summary.scannedFiles} files, ${summary.totalClassNameOccurrences} className attributes, ${summary.totalUtilityTokens} utility tokens`,
  ];

  for (const v of summary.violations) {
    lines.push(`  ${v.file}:${v.line} [${v.kind}] ${v.token} — ${v.message}`);
  }

  return lines.join("\n");
}
