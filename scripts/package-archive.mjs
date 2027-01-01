import { execFileSync } from "node:child_process";
import { lstatSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";

const MAX_ARCHIVE_BYTES = 128 * 1024 * 1024;

// A filename alone must never exempt an unreviewed file from the public allowlist.
export function isAppleDoubleSidecar(path, info = lstatSync(path)) {
  const name = basename(path);
  if (!name.startsWith("._") || info.isSymbolicLink() || !info.isFile() || info.size < 38 || info.size > 1024 * 1024) return false;
  try {
    const original = lstatSync(join(dirname(path), name.slice(2)));
    if (original.isSymbolicLink() || (!original.isFile() && !original.isDirectory())) return false;
    const data = readFileSync(path);
    if (data.readUInt32BE(0) !== 0x00051607 || data.readUInt32BE(4) !== 0x00020000) return false;
    const count = data.readUInt16BE(24);
    const tableEnd = 26 + count * 12;
    if (count < 1 || count > 16 || tableEnd > data.length) return false;
    const ranges = [];
    const ids = new Set();
    for (let index = 0; index < count; index++) {
      const entry = 26 + index * 12;
      const id = data.readUInt32BE(entry);
      const start = data.readUInt32BE(entry + 4);
      const end = start + data.readUInt32BE(entry + 8);
      // AppleDouble metadata has no data-fork entry (ID 1).
      if (![2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15].includes(id) || ids.has(id)
        || start < tableEnd || end > data.length || ranges.some(([low, high]) => start < high && end > low)) return false;
      ids.add(id);
      ranges.push([start, end]);
    }
    return true;
  } catch {
    return false;
  }
}

// Git is already required for source identity. Its index records archive modes
// even when the staging filesystem cannot represent POSIX permissions.
export function reviewedTar(root, members, prefix) {
  if (!prefix || /[\\/\0\r\n]/u.test(prefix) || [".", ".."].includes(prefix)) throw new Error("Invalid archive prefix.");
  const directory = lstatSync(root);
  if (!directory.isDirectory() || directory.isSymbolicLink()) throw new Error("Archive staging must be a regular directory, not a symlink.");
  const repository = mkdtempSync(join(tmpdir(), "omd-reviewed-archive-"));
  // Do not let inherited Git locations/configuration redirect writes to the
  // source checkout or another repository. Only this temporary object store is writable.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));
  Object.assign(env, {
    GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_ATTR_NOSYSTEM: "1",
    GIT_INDEX_FILE: join(repository, "reviewed.index"),
  });
  const git = (args, options = {}) => execFileSync("git", ["--git-dir", repository,
    "-c", "core.hooksPath=/dev/null", "-c", "core.attributesFile=/dev/null", ...args], {
    env, encoding: "utf8", timeout: 30_000, maxBuffer: MAX_ARCHIVE_BYTES, ...options,
  });
  try {
    git(["init", "--bare", "--quiet", "--template=", repository]);
    const names = new Set();
    const index = [];
    let bytes = 0;
    for (const { file, mode } of members) {
      if (typeof file !== "string" || /[\\\0\r\n]/u.test(file) || file.split("/").some(part => !part || [".", "..", ".git"].includes(part))) {
        throw new Error("Invalid archive member path.");
      }
      if (names.has(file)) throw new Error(`Duplicate archive member: ${file}`);
      if (!["100644", "100755"].includes(mode)) throw new Error(`Invalid archive member mode: ${file}`);
      names.add(file);
      let path = root;
      const parts = file.split("/");
      for (const [position, part] of parts.entries()) {
        path = join(path, part);
        const info = lstatSync(path);
        if (info.isSymbolicLink()) throw new Error(`Archive member must not be a symlink: ${file}`);
        if (position < parts.length - 1 ? !info.isDirectory() : !info.isFile()) throw new Error(`Archive member must be a regular file: ${file}`);
        if (position === parts.length - 1) bytes += info.size;
      }
      if (bytes > MAX_ARCHIVE_BYTES - 1024 * 1024) throw new Error("Reviewed archive exceeds the packaging size limit.");
      const hash = git(["hash-object", "-w", "--stdin"], { input: readFileSync(path) }).trim();
      index.push(`${mode} ${hash}\t${file}\0`);
    }
    git(["update-index", "-z", "--index-info"], { input: index.join("") });
    const tree = git(["write-tree"]).trim();
    return git(["-c", "tar.umask=0022", "archive", "--format=tar", `--prefix=${prefix}/`, tree], { encoding: null });
  } finally {
    rmSync(repository, { recursive: true, force: true });
  }
}
