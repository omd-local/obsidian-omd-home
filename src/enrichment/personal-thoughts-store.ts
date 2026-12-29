import { createHash, randomUUID } from "node:crypto";
import { lstat, readFile, realpath, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { normalizeRelativeMarkdownPath } from "./path-safety.ts";

export interface PersonalThoughtsStore {
  read(path: string): Promise<string | undefined>;
  write(path: string, fingerprint: string): Promise<void>;
}

interface Ledger {
  schema: 1;
  vault: string;
  receipts: Record<string, string>;
}

// All controller/store instances in this process share one queue per ledger.
// Each writer rereads under the queue, so saving B cannot erase A's receipt.
const queues = new Map<string, Promise<unknown>>();

export function personalThoughtsFingerprint(region: { path: string; prefix: string; block: string; suffix: string }): string {
  return createHash("sha256").update(JSON.stringify([region.path, region.prefix, region.block, region.suffix]), "utf8").digest("hex");
}

export function createPersonalThoughtsStore(vaultRoot: string, configDir: string, pluginId: string): PersonalThoughtsStore {
  if (typeof vaultRoot !== "string" || !vaultRoot || typeof configDir !== "string" || typeof pluginId !== "string"
    || !/^[a-z0-9][a-z0-9-]*$/u.test(pluginId)) throw new Error("The local ownership store identity is unavailable.");
  const parts = configDir.split("/");
  if (!parts.length || parts.some((part) => !part || part === "." || part === ".." || /[\\\0]/u.test(part))) {
    throw new Error("The local ownership configuration path is unsafe.");
  }
  const directory = join(vaultRoot, ...parts, "plugins", pluginId);
  const filename = join(directory, "personal-thoughts.json");

  const inspect = async (): Promise<string> => {
    const root = await realpath(vaultRoot);
    let current = root;
    for (const part of [...parts, "plugins", pluginId]) {
      current = join(current, part);
      const stat = await lstat(current);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error("The local ownership directory is unsafe.");
    }
    if (await realpath(directory) !== current) throw new Error("The local ownership directory changed.");
    try {
      const stat = await lstat(filename);
      if (stat.isSymbolicLink() || !stat.isFile() || stat.nlink !== 1) throw new Error("The local ownership ledger is unsafe.");
    } catch (error) {
      if (!isMissing(error)) throw error;
    }
    return root;
  };

  const load = async (): Promise<Ledger> => {
    const root = await inspect();
    let text: string;
    try { text = await readFile(filename, "utf8"); }
    catch (error) {
      if (isMissing(error)) return { schema: 1, vault: root, receipts: Object.create(null) as Record<string, string> };
      throw error;
    }
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("The local ownership ledger is damaged.");
    const ledger = value as Partial<Ledger>;
    if (ledger.schema !== 1 || ledger.vault !== root || !ledger.receipts || typeof ledger.receipts !== "object" || Array.isArray(ledger.receipts)) {
      throw new Error("The local ownership ledger has an unknown version or vault identity.");
    }
    for (const [path, fingerprint] of Object.entries(ledger.receipts)) {
      if (normalizeRelativeMarkdownPath(path) !== path || !/^[a-f0-9]{64}$/u.test(fingerprint)) throw new Error("The local ownership ledger is damaged.");
    }
    await inspect();
    return ledger as Ledger;
  };

  const serialize = <T>(operation: () => Promise<T>): Promise<T> => {
    const previous = queues.get(filename) ?? Promise.resolve();
    const pending = previous.catch(() => undefined).then(operation);
    queues.set(filename, pending);
    void pending.finally(() => { if (queues.get(filename) === pending) queues.delete(filename); }).catch(() => undefined);
    return pending;
  };

  return {
    read: async (path) => await serialize(async () => {
      if (normalizeRelativeMarkdownPath(path) !== path) throw new Error("The local ownership note path is unsafe.");
      const ledger = await load();
      return Object.hasOwn(ledger.receipts, path) ? ledger.receipts[path] : undefined;
    }),
    write: async (path, fingerprint) => await serialize(async () => {
      if (normalizeRelativeMarkdownPath(path) !== path || !/^[a-f0-9]{64}$/u.test(fingerprint)) throw new Error("The local ownership receipt is invalid.");
      const ledger = await load();
      Object.defineProperty(ledger.receipts, path, { value: fingerprint, enumerable: true, configurable: true, writable: true });
      const text = JSON.stringify(ledger) + "\n";
      const temporary = join(directory, `.personal-thoughts-${randomUUID()}.tmp`);
      try {
        await writeFile(temporary, text, { encoding: "utf8", flag: "wx", mode: 0o600 });
        await inspect();
        await rename(temporary, filename);
        if (await readFile(filename, "utf8") !== text) throw new Error("The local ownership receipt could not be verified.");
        await inspect();
      } finally {
        await unlink(temporary).catch((error: unknown) => { if (!isMissing(error)) throw error; });
      }
    }),
  };
}

function isMissing(error: unknown): boolean {
  return !!error && typeof error === "object" && "code" in error && error.code === "ENOENT";
}
