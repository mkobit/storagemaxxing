#!/usr/bin/env bun
// Sanity check: bun run typecheck (tsc --noEmit, .agents/hooks is in root tsconfig.json include)
// and: bun run lint

import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { readHookInput } from "./claude-hook";

const PROTECTED_BRANCH = "main";

// The body of a heredoc is data, so it is removed before the command is read.
const HEREDOC_PATTERN =
  /<<-?[ \t]*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n[ \t]*\2(?=\n|$)/g;
const TOKEN_PATTERN =
  /"(?:[^"\\]|\\.)*"|'[^']*'|&&|\|\||[;|&\n()]|[^\s;|&()"']+/g;
const SEPARATORS: ReadonlySet<string> = new Set([
  "&&",
  "||",
  ";",
  "|",
  "&",
  "\n",
  "(",
  ")",
]);

const resolveDirectory = (from: string, to: string): string =>
  resolve(
    from,
    to.replace(/^(["'])([\s\S]*)\1$/, "$2").replace(/^~(?=\/|$)/, homedir()),
  );

type GitCall = {
  readonly directory: string;
  readonly subcommand: string;
  readonly args: readonly string[];
};

const parseGitCall = (
  words: readonly string[],
  directory: string,
): GitCall | null => {
  const [option = "", value = "", ...rest] = words;
  if (option === "-C") {
    return parseGitCall(rest, resolveDirectory(directory, value));
  }
  if (option === "-c") return parseGitCall(rest, directory);
  if (option.startsWith("-")) return parseGitCall(words.slice(1), directory);
  return option === ""
    ? null
    : { directory, subcommand: option, args: words.slice(1) };
};

const createsBranch = ({ subcommand, args }: GitCall): boolean =>
  (subcommand === "checkout" && args.includes("-b")) ||
  (subcommand === "switch" && args.includes("-c"));

type Scan = {
  readonly directory: string;
  readonly words: readonly string[];
  readonly subshells: readonly string[];
  readonly branched: readonly string[];
  readonly commits: readonly string[];
};

const applyGitCall = (scan: Scan, call: GitCall | null): Scan => {
  if (call === null) return scan;
  if (createsBranch(call)) {
    return { ...scan, branched: [...scan.branched, call.directory] };
  }
  const isProtectedCandidate =
    call.subcommand === "commit" && !scan.branched.includes(call.directory);
  return isProtectedCandidate
    ? { ...scan, commits: [...scan.commits, call.directory] }
    : scan;
};

const applySegment = (scan: Scan): Scan => {
  const [first, target] = scan.words;
  if (first === "cd" && target !== undefined) {
    return { ...scan, directory: resolveDirectory(scan.directory, target) };
  }
  const gitIndex = scan.words.indexOf("git");
  return gitIndex === -1
    ? scan
    : applyGitCall(
        scan,
        parseGitCall(scan.words.slice(gitIndex + 1), scan.directory),
      );
};

const applySubshell = (scan: Scan, token: string): Scan => {
  if (token === "(") {
    return { ...scan, subshells: [...scan.subshells, scan.directory] };
  }
  if (token !== ")") return scan;
  return {
    ...scan,
    directory: scan.subshells.at(-1) ?? scan.directory,
    subshells: scan.subshells.slice(0, -1),
  };
};

const readToken = (scan: Scan, token: string): Scan =>
  SEPARATORS.has(token)
    ? applySubshell({ ...applySegment(scan), words: [] }, token)
    : { ...scan, words: [...scan.words, token] };

/** The directories where the command commits to a branch that exists now. */
const findCommitDirectories = (
  command: string,
  startDirectory: string,
): readonly string[] => {
  const tokens: readonly string[] =
    command.replace(HEREDOC_PATTERN, "$3").match(TOKEN_PATTERN) ?? [];
  return [...tokens, ";"].reduce(readToken, {
    directory: startDirectory,
    words: [],
    subshells: [],
    branched: [],
    commits: [],
  }).commits;
};

const readBranch = async (directory: string): Promise<string | null> => {
  const proc = Bun.spawn(["git", "rev-parse", "--abbrev-ref", "HEAD"], {
    cwd: directory,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    proc.exited,
  ]);
  return exitCode === 0 ? stdout.trim() : null;
};

const input = await readHookInput();
const startDirectory = input.cwd ?? input.workspaceRoot ?? ".";
// A directory that does not exist yet, or that comes from a variable, is
// judged by the start directory.
const directories = findCommitDirectories(
  input.tool_input?.command ?? "",
  startDirectory,
).map((directory) => (existsSync(directory) ? directory : startDirectory));
const branches = await Promise.all(directories.map(readBranch));

if (branches.includes(PROTECTED_BRANCH)) {
  process.stderr.write(
    `Refusing to run 'git commit' on local '${PROTECTED_BRANCH}' -- it is ` +
      "branch-protected (GH013) and every commit must land on a topic branch. " +
      "Run 'git checkout -b <topic-branch>' first, then retry the commit.\n",
  );
  process.exit(2);
}
