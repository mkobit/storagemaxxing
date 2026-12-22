import { afterEach, expect, test } from "bun:test";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

const root = process.cwd();
const scratch = resolve(".sbx-task");
mkdirSync(scratch, { recursive: true });
const dirs: string[] = [];
afterEach(() =>
  dirs
    .splice(0)
    .forEach((dir) => rmSync(dir, { recursive: true, force: true })),
);

function fixture() {
  const dir = mkdtempSync(join(scratch, "sbx-check-test-"));
  dirs.push(dir);
  mkdirSync(join(dir, ".sbx/kit"), { recursive: true });
  mkdirSync(join(dir, ".mise"), { recursive: true });
  writeFileSync(join(dir, "sbx"), "#!/bin/sh\nexit 0\n");
  chmodSync(join(dir, "sbx"), 0o755);
  for (const file of ["sbxenv.yaml", "sbxenv.agy.yaml", "sbxenv.claude.yaml"]) {
    writeFileSync(
      join(dir, ".sbx", file),
      readFileSync(join(root, ".sbx", file)),
    );
  }
  writeFileSync(
    join(dir, ".sbx/kit/spec.yaml"),
    readFileSync(join(root, ".sbx/kit/spec.yaml")),
  );
  writeFileSync(
    join(dir, ".sbx/kit/Dockerfile"),
    readFileSync(join(root, ".sbx/kit/Dockerfile")),
  );
  writeFileSync(
    join(dir, ".mise/config.toml"),
    '[tools]\nbun = "9.8.7"\n"github:gastownhall/beads" = "7.8.9"\n',
  );
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ packageManager: "bun@9.8.7", engines: { bun: "9.8.7" } }),
  );
  return dir;
}

function check(dir: string, installScript: string) {
  writeFileSync(join(dir, ".sbx/kit/install.sh"), installScript);
  return Bun.spawnSync(
    [process.execPath, join(root, "scripts/check-sbx-env.ts")],
    { cwd: dir, env: { ...process.env, PATH: `${dir}:${process.env.PATH}` } },
  );
}

test("native v3 kit validation runs when the kit builder is available", () => {
  const dir = fixture();
  writeFileSync(
    join(dir, "sbx"),
    '#!/bin/sh\nif [ "$*" = "kit builder status" ]; then exit 0; fi\n[ "$*" = "kit validate .sbx/kit" ] || exit 91\n',
  );
  expect(check(dir, "#!/bin/sh\nmise install\n").exitCode).toBe(0);
});

test("native v3 kit validation skips gracefully when the kit builder is unavailable", () => {
  const dir = fixture();
  writeFileSync(
    join(dir, "sbx"),
    '#!/bin/sh\nif [ "$*" = "kit builder status" ]; then exit 1; fi\nexit 91\n',
  );
  expect(check(dir, "#!/bin/sh\nmise install\n").exitCode).toBe(0);
});

test("native structural validation failures fail the check", () => {
  const dir = fixture();
  writeFileSync(
    join(dir, "sbx"),
    '#!/bin/sh\nif [ "$*" = "kit builder status" ]; then exit 0; fi\nif [ "$*" = "kit validate .sbx/kit" ]; then exit 7; fi\nexit 0\n',
  );
  expect(check(dir, "#!/bin/sh\nmise install\n").exitCode).toBe(1);
});

test("static environment checks reject an invalid workspace in each environment", () => {
  for (const file of ["sbxenv.yaml", "sbxenv.agy.yaml", "sbxenv.claude.yaml"]) {
    const dir = fixture();
    const path = join(dir, ".sbx", file);
    writeFileSync(
      path,
      readFileSync(path, "utf8").replace("clone: false", "clone: true"),
    );
    expect(check(dir, "#!/bin/sh\nmise install\n").exitCode).toBe(1);
  }
});

test("static environment checks require layered personal-base and chromium-headless composition", () => {
  const dir = fixture();
  const path = join(dir, ".sbx/sbxenv.yaml");
  writeFileSync(
    path,
    readFileSync(path, "utf8").replace(
      "  - ${{ env.args.kitsDir }}/chromium-headless\n",
      "",
    ),
  );
  expect(check(dir, "#!/bin/sh\nmise install\n").exitCode).toBe(1);
});

test("static environment checks reject docker.io image references", () => {
  for (const ref of [
    "docker.io/mkobit/personal-base",
    "registry-1.docker.io/mkobit/personal-base",
    "https://docker.io/mkobit/personal-base",
  ]) {
    const dir = fixture();
    const path = join(dir, ".sbx/sbxenv.yaml");
    writeFileSync(
      path,
      readFileSync(path, "utf8").replace(
        "${{ env.args.kitsDir }}/personal-base",
        ref,
      ),
    );
    expect(check(dir, "#!/bin/sh\nmise install\n").exitCode).toBe(1);
  }
});

test("SBX CI only installs tools and validates tracked configuration", () => {
  const workflow = Bun.YAML.parse(
    readFileSync(".github/workflows/sbx-validation.yml", "utf8"),
  ) as {
    jobs: { validate: { steps: { run?: string }[] } };
  };
  const commands = workflow.jobs.validate.steps
    .map((step) => step.run ?? "")
    .join("\n");
  expect(commands).toContain("bun run check:sbx-env");
  expect(commands).not.toMatch(
    /\bsbx\s+(?:login|settings|daemon|env\s+(?:create|exec|rm))\b/,
  );
  expect(commands).not.toMatch(/DOCKER_PAT|DOCKER_USERNAME|settings\.json/);
});

test("repository tool pins can change without a second pin in the kit", () => {
  expect(
    check(
      fixture(),
      '#!/bin/sh\nset -eu\ncd "$WORKSPACE_DIR"\nmise trust .mise/config.toml\nmise install\nmise reshim\n',
    ).exitCode,
  ).toBe(0);
});

test("the kit must install repository tools and reject separate global pins", () => {
  expect(
    check(
      fixture(),
      "#!/bin/sh\nmise use -g bun@9.8.7 && mise use -g github:gastownhall/beads@7.8.9\n",
    ).exitCode,
  ).toBe(1);
  expect(
    check(fixture(), "#!/bin/sh\nmise install\nmise use -g bun@9.8.7\n")
      .exitCode,
  ).toBe(1);
});

test("the project install script must not download chrome-headless-shell at runtime", () => {
  expect(
    check(
      fixture(),
      "#!/bin/sh\nmise install\ncurl -fsSL https://storage.googleapis.com/chrome-headless-shell-linux64.zip\n",
    ).exitCode,
  ).toBe(1);
});

test("the tool install script runs mise install in the assigned repository", () => {
  const dir = fixture();
  writeFileSync(
    join(dir, "mise"),
    '#!/bin/sh\nprintf "%s %s\\n" "$PWD" "$*" >> "$WORKSPACE_DIR/mise-calls"\n',
  );
  chmodSync(join(dir, "mise"), 0o755);
  const result = Bun.spawnSync(["sh", join(root, ".sbx/kit/install.sh")], {
    env: {
      ...process.env,
      WORKSPACE_DIR: dir,
      PATH: `${dir}:${process.env.PATH}`,
    },
  });
  expect(result.exitCode).toBe(0);
  expect(readFileSync(join(dir, "mise-calls"), "utf8")).toContain(
    `${dir} install\n`,
  );
  rmSync(join(dir, ".mise/config.toml"));
  expect(
    Bun.spawnSync(["sh", join(root, ".sbx/kit/install.sh")], {
      env: {
        ...process.env,
        WORKSPACE_DIR: dir,
        PATH: `${dir}:${process.env.PATH}`,
      },
    }).exitCode,
  ).not.toBe(0);
});
