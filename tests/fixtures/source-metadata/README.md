# Source metadata fixtures

All content is synthetic and contains no user notes, screenshots or credentials.

- `engine-url-b4.md` is derived from a loopback-only capture with the installed `omd 0.3.0b4` on 2026-12-14. The URL was replaced with `example.test` and the capture date fixed for deterministic tests. The frontmatter shape and body structure are preserved. It is not evidence that a newer engine has the same format.
- `clipper-candidate.md` is a synthetic rendered note matching the four properties and body/highlights layout of the [PR #29 candidate template at commit 5a7403a](https://github.com/omd-local/obsidian-omd-home/blob/5a7403a05426bf75cc99220f48b8ee70b5606292/docs/web-clipper/omd-home.json). It does not run the browser extension or certify native clipping.
- Reddit fixtures are generated during tests by the actual `prepareRedditTextCapture` implementation.

Tests decode only the simple scalar/list YAML used by these fixtures. Obsidian's native YAML parser and a real Web Clipper browser run require native acceptance; the installed `obsidian` npm package provides API types, not that runtime.
