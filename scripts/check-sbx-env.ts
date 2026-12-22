import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";

const FORBIDDEN_KEYS = [
  "secrets",
  "bindings",
  "registries",
  "localWorkspaces",
  "ports",
] as const;

const filesToCheck = [
  ".sbx/sbxenv.yaml",
  ".sbx/sbxenv.agy.yaml",
  ".sbx/sbxenv.claude.yaml",
] as const;
const kitSpecFile = ".sbx/kit/spec.yaml";
const kitDockerfile = ".sbx/kit/Dockerfile";
const kitInstallScript = ".sbx/kit/install.sh";
const kitDir = ".sbx/kit";

type MinimalCapability = {
  readonly type?: unknown;
  readonly config?: {
    readonly interactive?: unknown;
    readonly install?: readonly {
      readonly command?: readonly unknown[];
      readonly env?: readonly unknown[];
    }[];
  };
};

type MinimalKitSpec = {
  readonly displayName?: unknown;
  readonly schemaVersion?: unknown;
  readonly kind?: unknown;
  readonly dockerfile?: unknown;
  readonly sandbox?: unknown;
  readonly capabilities?: readonly MinimalCapability[];
};

type MinimalSbxEnv = {
  readonly name?: unknown;
  readonly agent?: unknown;
  readonly workspace?: { readonly clone?: unknown };
  readonly kits?: readonly unknown[];
  readonly args?: unknown;
  readonly additionalWorkspaces?: unknown;
};

function checkKitWithSbx(dir: string): boolean {
  try {
    execSync("command -v sbx", { stdio: "ignore" });
  } catch {
    console.warn("sbx CLI not found; skipping native kit validation");
    return true;
  }

  try {
    execSync("sbx kit builder status", { stdio: "ignore" });
  } catch {
    console.warn(
      "sbx kit builder unavailable; skipping daemon-backed v3 kit validation",
    );
    return true;
  }

  try {
    console.log(`Running host 'sbx kit validate ${dir}'...`);
    execSync(`sbx kit validate ${dir}`, { stdio: "inherit" });
    return true;
  } catch (err) {
    console.error(`Host 'sbx kit validate ${dir}' failed:`, err);
    return false;
  }
}

function checkKitSpec(file: string): boolean {
  if (!existsSync(file)) {
    console.error(`Missing expected kit spec file: ${file}`);
    return false;
  }

  const raw = readFileSync(file, "utf8");
  if (raw.includes(".pem")) {
    console.error(`File ${file} must not reference .pem keys`);
    return false;
  }

  let parsed: unknown;
  try {
    parsed = Bun.YAML.parse(raw);
  } catch (err) {
    console.error(`Failed to parse YAML in ${file}:`, err);
    return false;
  }

  if (typeof parsed !== "object" || parsed === null) {
    console.error(`File ${file} does not contain a YAML object`);
    return false;
  }

  const kit = parsed as MinimalKitSpec;
  if (typeof kit.displayName !== "string" || kit.displayName.length === 0) {
    console.error(`File ${file} is missing a valid displayName string`);
    return false;
  }
  if (kit.schemaVersion !== 3 && kit.schemaVersion !== "3") {
    console.error(`File ${file} must specify schemaVersion: "3"`);
    return false;
  }
  if (kit.kind !== "mixin") {
    console.error(`File ${file} must specify kind: mixin`);
    return false;
  }
  if ("sandbox" in kit && kit.sandbox !== undefined) {
    console.error(`File ${file} must not define a sandbox block`);
    return false;
  }
  if (kit.dockerfile !== "Dockerfile") {
    console.error(`File ${file} must specify dockerfile: Dockerfile`);
    return false;
  }

  const capabilities = kit.capabilities ?? [];
  if (capabilities.some((cap) => cap.type === "com.docker.sandbox/sbx@1")) {
    console.error(`File ${file} must not declare com.docker.sandbox/sbx@1`);
    return false;
  }

  const lifecycle = capabilities.find(
    (cap) => cap.type === "com.docker.sandbox/lifecycle@1",
  );
  if (!lifecycle?.config) {
    console.error(`File ${file} must declare com.docker.sandbox/lifecycle@1`);
    return false;
  }
  if (
    "interactive" in lifecycle.config &&
    lifecycle.config.interactive !== undefined
  ) {
    console.error(`File ${file} must not declare interactive lifecycle hooks`);
    return false;
  }

  const installHooks = lifecycle.config.install ?? [];
  const hasInstallHook = installHooks.some(
    (hook) =>
      hook.command?.[0] === "sh" &&
      hook.command?.[1] === "/opt/storagemaxxing/install.sh" &&
      Array.isArray(hook.env) &&
      hook.env.includes("WORKSPACE_DIR"),
  );
  if (!hasInstallHook) {
    console.error(
      `File ${file} must run [sh, /opt/storagemaxxing/install.sh] with WORKSPACE_DIR in env`,
    );
    return false;
  }

  if (!existsSync(kitDockerfile)) {
    console.error(`Missing expected kit Dockerfile: ${kitDockerfile}`);
    return false;
  }
  const dockerfile = readFileSync(kitDockerfile, "utf8");
  if (dockerfile.includes(".pem")) {
    console.error(`File ${kitDockerfile} must not reference .pem keys`);
    return false;
  }
  const fromLines = dockerfile
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("FROM "));
  if (fromLines[fromLines.length - 1] !== "FROM scratch") {
    console.error(`File ${kitDockerfile} must end with FROM scratch`);
    return false;
  }
  if (/^(ENTRYPOINT|CMD|USER|WORKDIR)\b/m.test(dockerfile)) {
    console.error(
      `File ${kitDockerfile} must not declare ENTRYPOINT, CMD, USER, or WORKDIR`,
    );
    return false;
  }
  if (!dockerfile.includes("COPY install.sh /opt/storagemaxxing/install.sh")) {
    console.error(
      `File ${kitDockerfile} must copy install.sh to /opt/storagemaxxing/install.sh`,
    );
    return false;
  }

  if (!existsSync(kitInstallScript)) {
    console.error(`Missing expected kit install script: ${kitInstallScript}`);
    return false;
  }
  const installScript = readFileSync(kitInstallScript, "utf8");
  if (installScript.includes(".pem")) {
    console.error(`File ${kitInstallScript} must not reference .pem keys`);
    return false;
  }
  if (installScript.includes("chrome-headless-shell")) {
    console.error(
      `File ${kitInstallScript} must not download chrome-headless-shell at runtime`,
    );
    return false;
  }
  try {
    execSync(`sh -n ${kitInstallScript}`, { stdio: "inherit" });
  } catch (err) {
    console.error(`Shell syntax check failed for ${kitInstallScript}:`, err);
    return false;
  }

  console.log(
    `✓ ${file} is valid (${kit.displayName}, schemaVersion: ${kit.schemaVersion})`,
  );
  return true;
}

function isDockerIoHost(host: string): boolean {
  const labels = host.toLowerCase().split(".");
  return (
    labels.length >= 2 &&
    labels[labels.length - 2] === "docker" &&
    labels[labels.length - 1] === "io"
  );
}

function tokenReferencesDockerIo(token: string): boolean {
  const trimmed = token.replace(/^['"`(]+|['"`),;]+$/g, "");
  if (trimmed.length === 0) {
    return false;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname && isDockerIoHost(parsed.hostname)) {
      return true;
    }
  } catch {
    // Not a full URL with scheme; check OCI/image reference prefix below.
  }

  const slashIdx = trimmed.indexOf("/");
  if (slashIdx <= 0) {
    return false;
  }
  const authority = trimmed.slice(0, slashIdx);
  const host = authority.split(":")[0] ?? "";
  return isDockerIoHost(host);
}

function hasDockerIoReference(value: unknown): boolean {
  if (typeof value === "string") {
    return value.split(/\s+/).some(tokenReferencesDockerIo);
  }
  if (Array.isArray(value)) {
    return value.some(hasDockerIoReference);
  }
  if (typeof value === "object" && value !== null) {
    return Object.entries(value).some(
      ([key, entry]) =>
        hasDockerIoReference(key) || hasDockerIoReference(entry),
    );
  }
  return false;
}

function checkFile(file: string): boolean {
  if (!existsSync(file)) {
    console.error(`Missing expected environment file: ${file}`);
    return false;
  }

  const raw = readFileSync(file, "utf8");
  if (raw.includes(".pem")) {
    console.error(`File ${file} must not reference .pem keys`);
    return false;
  }

  let parsed: unknown;
  try {
    parsed = Bun.YAML.parse(raw);
  } catch (err) {
    console.error(`Failed to parse YAML in ${file}:`, err);
    return false;
  }

  if (typeof parsed !== "object" || parsed === null) {
    console.error(`File ${file} does not contain a YAML object`);
    return false;
  }

  if (hasDockerIoReference(parsed)) {
    console.error(`File ${file} must not reference docker.io/ images`);
    return false;
  }

  const record = parsed as Record<string, unknown>;
  const foundForbidden = FORBIDDEN_KEYS.filter((key) => key in record);
  if (foundForbidden.length > 0) {
    console.error(
      `File ${file} contains forbidden tracked properties: ${foundForbidden.join(", ")}`,
    );
    return false;
  }

  const env = parsed as MinimalSbxEnv;
  if (env.workspace?.clone !== false) {
    console.error(`File ${file} must have workspace.clone: false`);
    return false;
  }

  const kits = (env.kits ?? []).filter(
    (entry): entry is string => typeof entry === "string",
  );
  const personalBaseIdx = kits.findIndex((entry) =>
    entry.endsWith("/personal-base"),
  );
  const chromiumIdx = kits.findIndex((entry) =>
    entry.endsWith("/chromium-headless"),
  );
  const localKitIdx = kits.indexOf("./kit");

  if (personalBaseIdx === -1 || chromiumIdx === -1 || localKitIdx === -1) {
    console.error(
      `File ${file} must compose personal-base, chromium-headless, and "./kit" in kits`,
    );
    return false;
  }
  if (!(personalBaseIdx < chromiumIdx && chromiumIdx < localKitIdx)) {
    console.error(
      `File ${file} must order kits as personal-base -> chromium-headless -> "./kit"`,
    );
    return false;
  }

  console.log(
    `✓ ${file} is valid (agent: ${String(env.agent)}, kits: ${kits.length})`,
  );
  return true;
}

function checkToolchainParity(): boolean {
  const miseFile = ".mise/config.toml";
  const pkgFile = "package.json";

  if (
    !existsSync(miseFile) ||
    !existsSync(pkgFile) ||
    !existsSync(kitInstallScript)
  ) {
    console.error("Missing required config files for toolchain parity check");
    return false;
  }

  let mise: { tools?: Record<string, string> };
  try {
    mise = Bun.TOML.parse(readFileSync(miseFile, "utf8")) as {
      tools?: Record<string, string>;
    };
  } catch (err) {
    console.error(`Failed to parse ${miseFile}:`, err);
    return false;
  }

  let pkg: {
    packageManager?: string;
    engines?: { bun?: string };
  };
  try {
    pkg = JSON.parse(readFileSync(pkgFile, "utf8")) as {
      packageManager?: string;
      engines?: { bun?: string };
    };
  } catch (err) {
    console.error(`Failed to parse ${pkgFile}:`, err);
    return false;
  }

  const installScript = readFileSync(kitInstallScript, "utf8");

  const miseBun = mise.tools?.["bun"];
  const miseBeads = mise.tools?.["github:gastownhall/beads"];

  if (!miseBun) {
    console.error(`${miseFile} missing tools.bun definition`);
    return false;
  }

  // Check package.json packageManager
  const pkgManagerBun = pkg.packageManager?.replace(/^bun@/, "");
  if (pkgManagerBun !== miseBun) {
    console.error(
      `Version mismatch: ${pkgFile} packageManager (${pkg.packageManager}) does not match ${miseFile} bun (${miseBun})`,
    );
    return false;
  }

  // Check package.json engines.bun
  if (pkg.engines?.bun !== miseBun) {
    console.error(
      `Version mismatch: ${pkgFile} engines.bun (${pkg.engines?.bun}) does not match ${miseFile} bun (${miseBun})`,
    );
    return false;
  }

  if (!/\bmise install\b/.test(installScript)) {
    console.error(
      `${kitInstallScript} must run mise install against the repository .mise/config.toml`,
    );
    return false;
  }

  if (/\bmise use\b|\b(?:bun|beads)@\d/.test(installScript)) {
    console.error(
      `${kitInstallScript} must use repository tool pins, without separate mise use or bun/beads versions`,
    );
    return false;
  }

  if (!miseBeads) {
    console.error(
      `${miseFile} missing tools.github:gastownhall/beads definition`,
    );
    return false;
  }

  console.log(
    `✓ Toolchain parity verified: bun@${miseBun}, beads@${miseBeads}`,
  );
  return true;
}

const kitPassed = checkKitSpec(kitSpecFile);
const envPassed = filesToCheck.every(checkFile);
const parityPassed = checkToolchainParity();
const nativeKitPassed = checkKitWithSbx(kitDir);

if (!kitPassed || !envPassed || !parityPassed || !nativeKitPassed) {
  process.exit(1);
}
