import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { companionHelperPath, discoverCalendarHelper, isCompanionHelperPath } from "../src/companion-discovery.ts";

function fixture(t: test.TestContext) {
  const homeDirectory = fs.realpathSync(fs.mkdtempSync(join(tmpdir(), "omd-companion-discovery-")));
  t.after(() => fs.rmSync(homeDirectory, { recursive: true, force: true }));
  const companion = join(homeDirectory, "Library/Application Support/OMD Home/Companion");
  const helper = join(companion, "omd-eventkit");
  const plugin = join(homeDirectory, "测试 vault/.obsidian/plugins/omd-home");
  const environment = {
    homeDirectory,
    platform: "darwin" as const,
    configuredPath: "",
    vaultBasePath: join(homeDirectory, "测试 vault"),
    manifestDirectory: ".obsidian/plugins/omd-home",
    fileSystem: fs,
  };
  const manifest = {
    schema_version: 1,
    companion_version: "1.0.0",
    helper_protocol_version: 3,
    calendar_safety_contract: 1,
    helper_sha256: createHash("sha256").update("precompiled helper fixture").digest("hex"),
    source_commit: "a".repeat(40),
    minimum_macos_version: "14.0",
    architectures: ["arm64", "x86_64"],
  };
  const install = (metadata: unknown = manifest) => {
    fs.mkdirSync(companion, { recursive: true });
    fs.writeFileSync(helper, "precompiled helper fixture", { mode: 0o755 });
    fs.writeFileSync(join(companion, "companion.json"), JSON.stringify(metadata));
  };
  return { homeDirectory, companion, helper, plugin, environment, manifest, install };
}

test("a shared installation is discovered across vaults without executing tools", (t) => {
  const f = fixture(t);
  f.install();
  assert.equal(companionHelperPath(f.homeDirectory), f.helper);
  assert.equal(isCompanionHelperPath(f.helper, f.homeDirectory), true);
  assert.equal(isCompanionHelperPath(`${f.helper}.old`, f.homeDirectory), false);
  const first = discoverCalendarHelper(f.environment);
  assert.deepEqual({ source: first.source, status: first.status, path: first.path, available: first.available }, {
    source: "companion", status: "ready", path: f.helper, available: true,
  });
  assert.equal(discoverCalendarHelper({ ...f.environment, vaultBasePath: "/another-vault" }).path, first.path);
});

test("WS8.7 unavailable filesystem inspection is unknown rather than an absent installation", (t) => {
  const f = fixture(t);
  const automatic = discoverCalendarHelper({ ...f.environment, fileSystem: undefined });
  assert.equal(automatic.status, "unknown");
  assert.equal(automatic.available, false);
  assert.match(automatic.message ?? "", /not.*verified|could not.*check/iu);
  const custom = discoverCalendarHelper({ ...f.environment, fileSystem: undefined, configuredPath: "/tmp/owned-helper" });
  assert.equal(custom.status, "unknown");
});

test("an explicit override is preserved even when invalid, without silently selecting the companion", (t) => {
  const f = fixture(t);
  f.install();
  const path = join(f.homeDirectory, "explicit missing QA wrapper");
  const result = discoverCalendarHelper({ ...f.environment, configuredPath: ` ${path} ` });
  assert.equal(result.source, "custom");
  assert.equal(result.path, path);
  assert.equal(result.available, false);
  assert.equal(result.status, "missing");
});

for (const code of ["EACCES", "EPERM", "EIO", "EBUSY"]) {
  test(`WS8.7 custom helper inspection ${code} is unknown without selecting another installation`, (t) => {
    const f = fixture(t);
    f.install();
    const path = join(f.homeDirectory, "owned custom helper");
    const inspected: string[] = [];
    const result = discoverCalendarHelper({
      ...f.environment,
      configuredPath: path,
      fileSystem: {
        ...fs,
        statSync: ((target) => {
          inspected.push(String(target));
          throw Object.assign(new Error("Component inspection unavailable"), { code });
        }) as typeof fs.statSync,
        accessSync: () => assert.fail("An uninspectable helper must not be checked for execution"),
      },
    });
    assert.equal(result.status, "unknown");
    assert.equal(result.path, path);
    assert.equal(result.source, "custom");
    assert.equal(result.available, false);
    assert.match(result.message ?? "", /could not be checked.*not been verified/iu);
    assert.deepEqual(inspected, [path], "An explicit override must not fall back to the installed companion");
  });

  test(`WS8.7 plugin-local helper inspection ${code} is unknown when the shared installation is absent`, (t) => {
    const f = fixture(t);
    const path = join(f.plugin, "omd-eventkit");
    const inspected: string[] = [];
    const result = discoverCalendarHelper({
      ...f.environment,
      fileSystem: {
        ...fs,
        statSync: ((target) => {
          inspected.push(String(target));
          throw Object.assign(new Error("Component inspection unavailable"), { code });
        }) as typeof fs.statSync,
        accessSync: () => assert.fail("An uninspectable helper must not be checked for execution"),
      },
    });
    assert.equal(result.status, "unknown");
    assert.equal(result.path, path);
    assert.equal(result.source, "plugin");
    assert.equal(result.available, false);
    assert.match(result.message ?? "", /could not be checked.*not been verified/iu);
    assert.deepEqual(inspected, [path]);
  });
}

for (const code of ["EPERM", "EIO", "EBUSY"]) {
  for (const source of ["custom", "plugin"] as const) {
    test(`WS8.7 ${source} helper execution inspection ${code} is unknown without losing its location`, (t) => {
      const f = fixture(t);
      if (source === "custom") f.install();
      const path = source === "custom" ? join(f.homeDirectory, "owned custom helper") : join(f.plugin, "omd-eventkit");
      if (source === "plugin") fs.mkdirSync(f.plugin, { recursive: true });
      fs.writeFileSync(path, "owned helper fixture", { mode: 0o755 });
      const inspected: string[] = [];
      const executionChecks: string[] = [];
      const result = discoverCalendarHelper({
        ...f.environment,
        configuredPath: source === "custom" ? path : "",
        fileSystem: {
          ...fs,
          statSync: ((target, options) => {
            inspected.push(String(target));
            return fs.statSync(target, options);
          }) as typeof fs.statSync,
          accessSync: (target) => {
            executionChecks.push(String(target));
            throw Object.assign(new Error("Execution capability inspection unavailable"), { code });
          },
        },
      });
      assert.equal(result.status, "unknown");
      assert.equal(result.path, path);
      assert.equal(result.source, source);
      assert.equal(result.available, false);
      assert.match(result.message ?? "", /could not be checked.*not been verified/iu);
      assert.deepEqual(inspected, [path], "Inspection uncertainty must not select a different installation");
      assert.deepEqual(executionChecks, [path]);
    });
  }
}

test("known absence during the execution check remains missing", (t) => {
  const f = fixture(t);
  const path = join(f.homeDirectory, "owned helper");
  fs.writeFileSync(path, "owned helper fixture", { mode: 0o755 });
  for (const code of ["ENOENT", "ENOTDIR"]) {
    const result = discoverCalendarHelper({
      ...f.environment,
      configuredPath: path,
      fileSystem: {
        ...fs,
        accessSync: () => { throw Object.assign(new Error("Helper disappeared during inspection"), { code }); },
      },
    });
    assert.equal(result.status, "missing");
    assert.equal(result.path, path);
    assert.equal(result.source, "custom");
    assert.equal(result.available, false);
  }
});

test("inspection unknown does not replace genuine absence or known nonexecutable targets", (t) => {
  const f = fixture(t);
  const nonDirectory = join(f.homeDirectory, "plain file");
  const notExecutable = join(f.homeDirectory, "nonexecutable helper");
  fs.writeFileSync(nonDirectory, "not a directory");
  fs.writeFileSync(notExecutable, "not executable", { mode: 0o644 });
  for (const path of [join(f.homeDirectory, "absent helper"), join(nonDirectory, "omd-eventkit"), f.homeDirectory, notExecutable]) {
    const result = discoverCalendarHelper({ ...f.environment, configuredPath: path });
    assert.deepEqual({ status: result.status, available: result.available, path: result.path, source: result.source }, {
      status: "missing", available: false, path, source: "custom",
    });
  }
});

test("an uninspectable custom helper recovers at the same path without a cached unknown or fallback", (t) => {
  const f = fixture(t);
  f.install();
  const path = join(f.homeDirectory, "recovering helper");
  fs.writeFileSync(path, "owned helper fixture", { mode: 0o755 });
  let denied = true;
  let executionChecks = 0;
  const fileSystem = {
    ...fs,
    statSync: ((target, options) => {
      assert.equal(String(target), path);
      if (denied) throw Object.assign(new Error("Component inspection unavailable"), { code: "EACCES" });
      return fs.statSync(target, options);
    }) as typeof fs.statSync,
    accessSync: (target: fs.PathLike, mode?: number) => {
      executionChecks += 1;
      fs.accessSync(target, mode);
    },
  };
  const environment = { ...f.environment, configuredPath: path, fileSystem };
  assert.equal(discoverCalendarHelper(environment).status, "unknown");
  assert.equal(executionChecks, 0);
  denied = false;
  const recovered = discoverCalendarHelper(environment);
  assert.deepEqual({ path: recovered.path, source: recovered.source, status: recovered.status, available: recovered.available }, {
    path, source: "custom", status: "ready", available: true,
  });
  assert.equal(executionChecks, 1);
});

test("shared component inspection denial remains unknown and never falls back to a plugin helper", (t) => {
  const f = fixture(t);
  const result = discoverCalendarHelper({
    ...f.environment,
    fileSystem: {
      ...fs,
      lstatSync: (() => { throw Object.assign(new Error("Component inspection unavailable"), { code: "EACCES" }); }) as typeof fs.lstatSync,
      statSync: (() => assert.fail("Shared unknown must not fall back to a plugin helper")) as typeof fs.statSync,
    },
  });
  assert.equal(result.status, "unknown");
  assert.equal(result.source, "companion");
  assert.equal(result.available, false);
});

test("existing plugin-local helpers stay usable and no installation is attempted when absent", (t) => {
  const f = fixture(t);
  const missing = discoverCalendarHelper(f.environment);
  assert.equal(missing.available, false);
  assert.equal(missing.status, "missing");
  assert.equal(fs.existsSync(f.companion), false);
  fs.mkdirSync(f.plugin, { recursive: true });
  fs.writeFileSync(join(f.plugin, "omd-eventkit"), "existing executable", { mode: 0o755 });
  const result = discoverCalendarHelper(f.environment);
  assert.equal(result.source, "plugin");
  assert.equal(result.path, join(f.plugin, "omd-eventkit"));
  assert.equal(result.available, true);
});

test("automatic discovery rejects an executable with missing, stale or malformed identity", (t) => {
  const f = fixture(t);
  for (const changed of [
    { schema_version: 2 }, { companion_version: "2.0.0" }, { helper_protocol_version: 2 },
    { calendar_safety_contract: 0 }, { helper_sha256: "0".repeat(64) },
    { source_commit: "latest" }, { minimum_macos_version: "10.0" }, { architectures: ["arm64"] },
  ]) {
    f.install({ ...f.manifest, ...changed });
    const result = discoverCalendarHelper(f.environment);
    assert.equal(result.source, "companion");
    assert.equal(result.status, "incompatible");
    assert.equal(result.available, false);
  }
  f.install();
  fs.writeFileSync(join(f.companion, "companion.json"), "not JSON");
  assert.equal(discoverCalendarHelper(f.environment).status, "incompatible");
  fs.rmSync(join(f.companion, "companion.json"));
  assert.equal(discoverCalendarHelper(f.environment).status, "incompatible");
});

test("changed or nonexecutable shared binaries are not treated as already installed", (t) => {
  const f = fixture(t);
  f.install();
  assert.equal(discoverCalendarHelper(f.environment).available, true);
  fs.writeFileSync(f.helper, "changed after initial discovery");
  assert.equal(discoverCalendarHelper(f.environment).status, "incompatible");
  f.install();
  const denied: string[] = [];
  assert.equal(discoverCalendarHelper({ ...f.environment, fileSystem: {
    ...fs,
    accessSync: (path, mode) => {
      if (String(path) === f.helper && mode === fs.constants.X_OK) {
        denied.push(String(path));
        throw Object.assign(new Error("Synthetic execution permission denied"), { code: "EACCES" });
      }
      fs.accessSync(path, mode);
    },
  } }).available, false);
  assert.deepEqual(denied, [f.helper], "the production X_OK denial must be checked on every filesystem");
});

test("pointing an override at the shared component cannot bypass its identity verification", (t) => {
  const f = fixture(t);
  f.install({ ...f.manifest, helper_sha256: "0".repeat(64) });
  const configuredPath = `${f.companion}/./omd-eventkit`;
  assert.equal(isCompanionHelperPath(configuredPath, f.homeDirectory), true);
  const result = discoverCalendarHelper({ ...f.environment, configuredPath });
  assert.equal(result.source, "custom");
  assert.equal(result.path, configuredPath);
  assert.equal(result.status, "incompatible");
  assert.equal(result.available, false);
});

test("oversized metadata is rejected before reading its contents", (t) => {
  const f = fixture(t);
  f.install();
  fs.writeFileSync(join(f.companion, "companion.json"), " ".repeat(16_385));
  const result = discoverCalendarHelper({ ...f.environment, fileSystem: {
    ...fs,
    readFileSync: (() => { throw new Error("must not read oversized metadata"); }) as typeof fs.readFileSync,
  } });
  assert.equal(result.status, "incompatible");
});

test("shared helper, metadata and installation directory must not be symlinks", (t) => {
  const f = fixture(t);
  for (const target of ["omd-eventkit", "companion.json"]) {
    f.install();
    const path = join(f.companion, target);
    const real = `${path}.real`;
    fs.renameSync(path, real);
    fs.symlinkSync(real, path);
    assert.equal(discoverCalendarHelper(f.environment).status, "incompatible");
    fs.rmSync(path);
    fs.rmSync(real);
  }
  f.install();
  fs.renameSync(f.companion, `${f.companion}.real`);
  fs.symlinkSync(`${f.companion}.real`, f.companion);
  assert.equal(discoverCalendarHelper(f.environment).status, "incompatible");
});

test("discovery ignores Terminal PATH and non-macOS never probes shared Calendar files", (t) => {
  const f = fixture(t);
  const result = discoverCalendarHelper({ ...f.environment, platform: "linux", fileSystem: {
    ...fs,
    statSync: () => { throw new Error("unexpected filesystem probe"); },
    lstatSync: () => { throw new Error("unexpected filesystem probe"); },
  } });
  assert.equal(result.available, false);
  assert.equal(result.path, "");
});
