# Contributing to OMD Home

## Report a bug or suggest a feature

Check existing [issues](https://github.com/omd-local/obsidian-omd-home/issues)
before opening one. Include the problem, expected behavior, plugin/Obsidian
versions, and the smallest redacted reproduction using synthetic inputs.
For a feature, explain the workflow and the outcome you need.

Report suspected vulnerabilities privately as described in [SECURITY.md](SECURITY.md).
Never post credentials, API keys, browser cookies, raw QA screenshots, device
details, personal vault content or individual acceptance records in public issues
or pull requests. Keep detailed evidence private; share only the redacted facts
needed to reproduce the problem.

## Set up a source checkout

Fork this repository on GitHub, clone your fork, and create a branch from its
current `main`. Replace `YOUR-USERNAME` before running:

```sh
git clone https://github.com/YOUR-USERNAME/obsidian-omd-home.git
cd obsidian-omd-home
git switch -c my-change
```

Use **Node.js 24** and npm, matching [CI](.github/workflows/ci.yml), plus `python3`
on your `PATH` with the standard-library `venv` module available. Ordinary tests
launch Python and create temporary virtual environments. Check Python before
running the source checks:

```sh
python3 --version
python3 -m venv --help
```

From the checkout:

```sh
npm ci
npm audit --audit-level=low
npm run check
npm run lint -- --max-warnings=0
```

`check` runs typechecking, lint, tests and the production build. The final command
also applies CI's zero-warning lint gate. The audit includes development and build
dependencies. Ordinary source checks need no OMD engine, Ollama, models or paid
accounts.

Production builds pin in-plugin setup links to the source commit, so candidate
guides work before merging. A Git checkout detects its commit automatically;
Git-generated source archives carry that identity in `.build-source-commit`
through the `export-subst` attribute. Both build with ordinary `npm run build`.
For a copied source tree without either form of metadata, set
`OMD_BUILD_SOURCE_COMMIT` to its full lowercase 40-character source commit.
Setting the same commit explicitly produces the same bundle. This variable is
a build input, not an Obsidian setting.

## Test only disposable data

Follow the [testing guide](docs/testing.md) using a disposable vault and
[synthetic fixtures](docs/manual-test-fixtures/README.md). After building,
`npm run install:test-vault` copies the plugin into this checkout's `test-vault`
and enables it there; open that folder in Obsidian for local checks. It also copies
an already-built EventKit helper when present. Never point tests at a personal vault.

One packaged-engine integration test is skipped unless `OMD_TEST_ENGINE_PATH` is
set. On macOS, set it only to the absolute launcher path of a trusted, independently
installed `OMD Engine.app/Contents/MacOS/omd` when testing that bundle:

```sh
OMD_TEST_ENGINE_PATH='/absolute/path/to/OMD Engine.app/Contents/MacOS/omd' \
  node --experimental-strip-types --test tests/first-install-guidance.test.ts
```

This executes the bundle's Python and tests bridge search in a temporary synthetic
vault, including a launcher symlink. It does not verify first installation,
Capture, models, hosted accounts, permissions or the native Obsidian interface.

## Prepare a small pull request

Target `main` and explain the problem, resulting change and validation performed.
Keep changes focused and reuse existing components and styles. For UI changes,
record which native Obsidian interactions you checked; label anything untested
explicitly. Passing source checks alone does not establish native UI acceptance.

Read the [module and data-flow map](docs/architecture.md) before changing a
source, Calendar, AI or process boundary.

Preserve the independent installation boundary: users install OMD, Python,
Ollama, helpers and models outside Obsidian. Plugin changes may guide users or copy
commands for them to run; they must not install or update those dependencies.

Do not commit generated assets (`main.js`, `styles.css`, `dist/`), `node_modules/`,
test-vault runtime files, personal settings, real vaults or private QA evidence.
Review your diff before submitting.

## Respect existing licenses

OMD Home is source-available under the [PolyForm Shield License 1.0.0](LICENSE).
Read those terms and preserve required notices. Check [third-party notices](THIRD_PARTY_NOTICES)
before adding or reusing third-party code, and retain its required attribution.
