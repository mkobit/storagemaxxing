import { deleteCloudflareWorker } from "./sweep-pr-previews.ts";

export interface TeardownOptions {
  readonly accountId: string;
  readonly workerName: string;
  readonly cloudflareToken: string;
  readonly fetchFn?: typeof fetch;
  readonly log?: (message: string) => void;
}

export interface TeardownArgs {
  readonly accountId: string;
  readonly workerName: string;
  readonly cloudflareToken: string;
}

function getArg(args: readonly string[], name: string): string | undefined {
  const prefix = `--${name}=`;
  const inline = args.find((a) => a.startsWith(prefix));
  if (inline !== undefined) {
    return inline.slice(prefix.length);
  }
  const idx = args.indexOf(`--${name}`);
  if (idx !== -1 && idx + 1 < args.length) {
    return args[idx + 1];
  }
  return undefined;
}

function requireValue(value: string | undefined, label: string): string {
  if (value === undefined || value.trim().length === 0) {
    throw new Error(`Missing required ${label}.`);
  }
  return value.trim();
}

export function parseTeardownArgs(
  args: readonly string[],
  env: Readonly<Record<string, string | undefined>> = process.env,
): TeardownArgs {
  const workerName = requireValue(
    getArg(args, "name") ?? env.PREVIEW_WORKER_NAME,
    "worker name (--name or PREVIEW_WORKER_NAME)",
  );
  const accountId = requireValue(
    getArg(args, "account-id") ?? env.CLOUDFLARE_ACCOUNT_ID,
    "CLOUDFLARE_ACCOUNT_ID or --account-id",
  );
  const cloudflareToken = requireValue(
    getArg(args, "cf-token") ?? env.CLOUDFLARE_API_TOKEN,
    "CLOUDFLARE_API_TOKEN or --cf-token",
  );

  return {
    accountId,
    workerName,
    cloudflareToken,
  };
}

export async function teardownPreviewWorker(
  options: TeardownOptions,
): Promise<void> {
  const {
    accountId,
    workerName,
    cloudflareToken,
    fetchFn = fetch,
    log = console.log,
  } = options;

  await deleteCloudflareWorker(accountId, workerName, cloudflareToken, fetchFn);
  log(`Preview worker "${workerName}" deleted (or already absent).`);
}

async function main(): Promise<void> {
  const parsed = parseTeardownArgs(process.argv.slice(2), process.env);
  await teardownPreviewWorker(parsed);
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
