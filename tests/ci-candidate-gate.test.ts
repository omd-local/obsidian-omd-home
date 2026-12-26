import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import test from "node:test";

const workflow = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
const verify = workflow.split("\n  verify:\n")[1]?.split("\n  attest-candidate:\n")[0] ?? "";

test("required verify rejects unsuccessful builds and missing candidate identities", () => {
  assert.match(verify, /^    needs: \[build, companion\]$/mu);
  assert.match(verify, /^    if: always\(\)$/mu);
  assert.match(verify, /BUILD_RESULT: \$\{\{ needs\.build\.result \}\}/u);
  assert.match(verify, /CANDIDATE_ARTIFACT_ID: \$\{\{ needs\.build\.outputs\.candidate-artifact-id \}\}/u);
  const block = verify.match(/        run: \|\n([\s\S]+?)(?=\n      - name:)/u)?.[1];
  assert.ok(block, "verify must execute the prerequisite guard before artifact download");
  const script = block.replace(/^          /gmu, "");
  for (const result of ["success", "failure", "cancelled", "skipped", ""]) {
    for (const id of ["123", "", "0", "-1", "not-an-id"]) {
      const execution = spawnSync("bash", ["-e", "-c", script], {
        env: { ...process.env, BUILD_RESULT: result, CANDIDATE_ARTIFACT_ID: id,
          EVENT_NAME: "pull_request", COMPANION_RESULT: "success", COMPANION_ARTIFACT_ID: "456" },
        encoding: "utf8",
      });
      assert.ifError(execution.error);
      assert.equal(execution.status === 0, result === "success" && id === "123", `${result}/${id}`);
    }
  }
});

test("required verify rejects missing or failed Companion builds and allows only the scheduled skip", () => {
  const block = verify.match(/        run: \|\n([\s\S]+?)(?=\n      - name:)/u)?.[1];
  assert.ok(block);
  const script = block.replace(/^          /gmu, "");
  assert.match(verify, /COMPANION_RESULT: \$\{\{ needs\.companion\.result \}\}/u);
  assert.match(verify, /COMPANION_ARTIFACT_ID: \$\{\{ needs\.companion\.outputs\.artifact-id \}\}/u);
  for (const event of ["pull_request", "push", "workflow_dispatch", "schedule"]) {
    for (const result of ["success", "failure", "cancelled", "skipped", ""]) {
      for (const id of ["456", "", "0", "invalid"]) {
        const execution = spawnSync("bash", ["-e", "-c", script], {
          env: { ...process.env, BUILD_RESULT: "success", CANDIDATE_ARTIFACT_ID: "123",
            EVENT_NAME: event, COMPANION_RESULT: result, COMPANION_ARTIFACT_ID: id },
          encoding: "utf8",
        });
        assert.ifError(execution.error);
        const expected = event === "schedule" ? result === "skipped" : result === "success" && id === "456";
        assert.equal(execution.status === 0, expected, `${event}/${result}/${id}`);
      }
    }
  }
});

test("attestation consumes only the candidate passed by required verify", () => {
  assert.match(workflow, /candidate-artifact-id: \$\{\{ steps\.candidate-upload\.outputs\.artifact-id \}\}/u);
  assert.match(verify, /artifact-ids: \$\{\{ needs\.build\.outputs\.candidate-artifact-id \}\}/u);
  assert.match(verify, /run: sha256sum -c SHA256SUMS/u);
  assert.doesNotMatch(verify, /continue-on-error/u);
  const attestation = workflow.split("\n  attest-candidate:\n")[1] ?? "";
  assert.match(attestation, /^    needs: verify$/mu);
  assert.match(attestation, /if: github\.event_name == 'workflow_dispatch' && github\.ref == 'refs\/heads\/main'/u);
  assert.match(attestation, /artifact-ids: \$\{\{ needs\.verify\.outputs\.candidate-artifact-id \}\}/u);
});
