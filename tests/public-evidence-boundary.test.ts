import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const privatePath = /(?:^|\/)\.private-qa(?:\/|$)|^docs\/(?:verification(?:\/|$)|assets\/ui-backlog(?:\/|$)|(?:native-obsidian-acceptance|deepseek-acceptance|enrichment-evidence-acceptance|manual-test-plan|ui-backlog|release-ux-report|cookie-setup-verification[^/]*|ux-[^/]*)\.md$)/u;
const privateLink = /(?:^|[/(])(?:verification\/|assets\/ui-backlog\/|(?:native-obsidian-acceptance|deepseek-acceptance|enrichment-evidence-acceptance|manual-test-plan|ui-backlog|release-ux-report|cookie-setup-verification[^/)\s]*|ux-[^/)\s]*)\.md)/u;
const publicRasterAssets = new Set([
  "docs/assets/omd-home-preview.png",
  "docs/assets/omd-home-icon.png",
  // Native demonstrations recorded in an isolated public-data demo vault.
  "docs/assets/brand-demos/capture.png",
  "docs/assets/brand-demos/capture.webp",
  "docs/assets/brand-demos/review.png",
  "docs/assets/brand-demos/review.webp",
  "docs/assets/brand-demos/revisit.png",
  "docs/assets/brand-demos/revisit.webp",
  "docs/assets/brand-demos/ask.png",
  "docs/assets/brand-demos/ask.webp",
  "docs/manual-test-fixtures/generated/english-ocr.png",
  "docs/manual-test-fixtures/generated/simplified-chinese-english-ocr.png",
  "docs/manual-test-fixtures/generated/traditional-chinese-english-ocr.png",
]);

function publishedFiles(): string[] {
  const result = spawnSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, "publication checks require a readable Git index");
  return [...new Set(result.stdout.split("\0").filter(Boolean))]
    .filter((file) => existsSync(path.join(root, file)));
}

test("public files exclude private acceptance records and unreviewed screenshots", () => {
  for (const file of publishedFiles()) {
    assert.doesNotMatch(file, privatePath, `${file} belongs in private storage`);
    if (/\.(?:png|jpe?g|webp|gif|avif|heic|tiff?|bmp)$/iu.test(file)) {
      assert.equal(publicRasterAssets.has(file), true, `${file} needs review as a synthetic public product asset`);
    }
  }
});

test("public guides do not link retired manual evidence", () => {
  for (const file of publishedFiles()) {
    if ((file.startsWith("docs/") || file.startsWith("README")) && file.endsWith(".md")) {
      assert.equal(privateLink.test(readFileSync(path.join(root, file), "utf8")), false, `${file} links private records`);
    }
  }
});
