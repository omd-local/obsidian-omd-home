import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { formatAiAnswerForClipboard, scopedAiAnswerText } from "../src/ai-answer.ts";
import { OmdBridge } from "../src/omd-bridge.ts";

const repositoryRoot = fileURLToPath(new URL("../", import.meta.url));

const probe = String.raw`
import json
from types import SimpleNamespace
import bridge.omd_home_bridge as bridge

MORNING = 'At Atlas depot, the morning gate uses a red key marked 73.'
EVENING = 'At Atlas depot, the evening gate uses a green badge marked 89.'

def material(bodies, *, title='Atlas depot', path='Atlas.md', kind='section', query='What are the marked numbers?', anchors=None):
    # These synthetic raw paragraphs are the source fixture, never model claims.
    # Explicit anchors=() represents legacy or truncated material without proof.
    blocks = [SimpleNamespace(path=path, title=title, heading='Procedure', kind=kind, text=body, score=1, source_anchors=(anchors if anchors is not None else ({'version': 1, 'quote': body, 'before': '', 'after': ''},))) for body in bodies]
    catalog = bridge._source_catalog(blocks)
    entries = [bridge._block_context_entry(i, block, catalog[block.path]) for i, block in enumerate(blocks, 1)]
    source = bridge._block_context(query, blocks)
    return bridge._transmitted_evidence(blocks, entries, source, source), source

def execute(claims, *, bodies=(MORNING, EVENING), section='source_states', citations=('S1',), **kwargs):
    hits, source = material(bodies, **kwargs)
    value = {'source_states': [], 'model_inference': []}
    value['source_states'] = [{'claim': 'The original procedures are available.', 'citations': ['S1']}]
    value[section] = [{'claim': claim, 'citations': list(citations)} for claim in claims]
    result = SimpleNamespace(structured=value, text='UNTRUSTED RAW MODEL TEXT', provider='ollama', actual_model='qwen3:4b-instruct', usage={}, timing={})
    return bridge._execute_result(result, hits, source, 'sparse', None, [], 'What are the marked numbers?')

cases = {
    'wrong79': execute(['At Atlas depot, the evening gate uses a green badge marked 79.']),
    'correct': execute([MORNING, EVENING]),
    'swapped': execute(['At Atlas depot, the evening gate uses a green badge marked 73.']),
    'inference79': execute(['The green badge is marked 79.'], section='model_inference'),
    'calculation': execute(['The sum is 162.'], section='model_inference'),
    'query79': execute(['The evening badge is 79.'], query='Is the evening badge 79?'),
    'metadata79': execute(['The evening badge is 79.'], title='The evening badge is 79.', path='79.md'),
    'cross_body': execute(['Evening code is 79.'], bodies=('Evening code is', '79.')),
    'wrong_source': None,
    'unknown_citation': execute(['The evening badge is 79.'], citations=('S99',)),
    'no_citation': execute(['The evening badge is 79.'], citations=()),
    'generated': execute(['Code is 79.'], bodies=('Code is 79.',), kind='outline'),
    'unrelated79': execute(['At Atlas depot, the evening gate uses a green badge marked 79.'], bodies=(EVENING, 'The archive version is 79.')),
    'negation': execute(['The evening gate uses badge 89.'], bodies=('It is false that The evening gate uses badge 89.',)),
    'condition': execute(['The evening gate uses badge 89.'], bodies=('The evening gate uses badge 89 only if approved.',)),
    'soft_condition': execute(['The evening gate uses badge 89.'], bodies=('If approved,\nThe evening gate uses badge 89.',)),
    'zh_condition': execute(['晚班使用89号徽章。'], bodies=('如果获批，晚班使用89号徽章。',)),
    'decimal_boundary': execute(['The dose is 8.'], bodies=('The dose is 8.9 mg.',)),
    'approx': execute(['8.9 kg is required.'], bodies=('The amount is approx. 8.9 kg is required.',)),
    'min': execute(['8.9 mg is required.'], bodies=('Min. 8.9 mg is required.',)),
    'max': execute(['8.9 mg is allowed.'], bodies=('Max. 8.9 mg is allowed.',)),
    'number_abbreviation': execute(['89 is closed.'], bodies=('Door No. 89 is closed.',)),
    'average': execute(['8.9 kg is required.'], bodies=('Avg. 8.9 kg is required.',)),
    'estimate': execute(['89 days are needed.'], bodies=('Est. 89 days are needed.',)),
    'circa': execute(['89 units.'], bodies=('The target is ca. 89 units.',)),
    'anchor_context79': execute(['The evening badge is 79.'], anchors=({'version': 1, 'quote': EVENING, 'before': 'The evening badge is 79.', 'after': ''},)),
    'no_raw_anchor': execute([EVENING], anchors=()),
    'upstream_cut': execute(['The dose is 8.'], bodies=('The dose is 8.',), anchors=({'version': 1, 'quote': 'The dose is 8.9 mg.', 'before': '', 'after': ''},)),
    'nonnumeric': execute(['The evening gate uses a green badge.']),
}
exact_numeric_sentences = [
    'The dose is 8.9 mg.', 'The temperature is -8.9 °C.', 'The temperature is −8.9 °C.',
    'The rate is 8.9%.', 'The valid range is 73–89.', 'The date is 2027-01-02.',
    'The version is 0.3.0b7.', 'The code is 0089.', '徽章编号是八十九。', '徽章编号是兩百。',
    '徽章编号是８９。', 'الرقم هو ٨٩.', 'The badge is eighty-nine.',
    'If approved,\nThe evening gate uses badge 89.', 'Door No. 89 is closed.',
]
cases['exact_numeric'] = [execute([' '.join(sentence.split())], bodies=(sentence,)) for sentence in exact_numeric_sentences]
cases['altered_numeric'] = [
    execute(['徽章编号是七十九。'], bodies=('徽章编号是八十九。',)),
    execute(['徽章编号是７９。'], bodies=('徽章编号是８９。',)),
    execute(['الرقم هو ٧٩.'], bodies=('الرقم هو ٨٩.',)),
    execute(['The badge is seventy-nine.'], bodies=('The badge is eighty-nine.',)),
    execute(['The temperature is 8.9 °C.'], bodies=('The temperature is -8.9 °C.',)),
    execute(['The rate is 8.9.'], bodies=('The rate is 8.9%.',)),
]
hits, source = material((EVENING,))
other, _ = material(('The evening badge is 79.',), path='Other.md')
result = SimpleNamespace(structured={'source_states': [{'claim': 'The evening badge is 79.', 'citations': ['S1']}], 'model_inference': []}, provider='ollama', actual_model='qwen3:4b-instruct', usage={}, timing={})
cases['wrong_source'] = bridge._execute_result(result, [*hits, *other], source, 'sparse', None, [], 'What is the badge?')
print(json.dumps(cases))
`;

function cases(): Record<string, any> {
  const result = spawnSync("python3", ["-B", "-c", probe], { cwd: repositoryRoot, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout) as Record<string, any>;
}

function runExtraProbe(extra: string): any {
  const code = probe.replace("print(json.dumps(cases))", extra);
  const result = spawnSync("python3", ["-B", "-c", code], { cwd: repositoryRoot, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test("numeric evidence rejects invented values, role swaps and inference bypass while retaining original sources", () => {
  const values = cases();
  for (const key of ["wrong79", "swapped", "inference79", "calculation", "query79", "metadata79", "cross_body", "wrong_source", "unrelated79", "negation", "condition", "soft_condition", "zh_condition", "decimal_boundary", "approx", "min", "max", "number_abbreviation", "average", "estimate", "circa", "anchor_context79"]) {
    const answer = values[key];
    assert.equal(answer.verification, "numeric_evidence_fallback", key);
    assert.ok(answer.warnings.includes("answer_numeric_evidence_unverified"), key);
    assert.match(answer.text, /numeric.+could not be verified.+withheld/isu, key);
    assert.match(answer.text, /original excerpts/iu, key);
    assert.ok(answer.evidence.length, key);
  }
  assert.doesNotMatch(values.wrong79.text, /marked 79/u);
  assert.match(values.wrong79.text, /marked 89/u);
  assert.match(values.unrelated79.text, /archive version is 79/u);
  assert.equal(values.correct.verification, undefined);
  assert.deepEqual(values.correct.warnings, []);
  assert.match(values.correct.text, /marked 73/u);
  assert.match(values.correct.text, /marked 89/u);
  assert.equal(values.nonnumeric.verification, undefined);
  for (const key of ["unknown_citation", "no_citation"]) {
    assert.ok(values[key].warnings.includes("answer_citation_coverage_incomplete"), key);
    assert.equal(values[key].verification, undefined, key);
  }
  assert.equal(values.generated.verification, "numeric_evidence_fallback");
  assert.match(values.generated.text, /no original body excerpt/iu);
  assert.equal(values.anchor_context79.evidence[0].source_anchor.before, "The evening badge is 79.");
  assert.doesNotMatch(values.anchor_context79.text, /The evening badge is 79/u);
  for (const key of ["no_raw_anchor", "upstream_cut"]) {
    assert.equal(values[key].verification, "numeric_evidence_fallback", key);
    assert.match(values[key].text, /no original body excerpt/iu, key);
    assert.ok(values[key].evidence.length, key);
  }
  assert.doesNotMatch(values.upstream_cut.text, /The dose is 8\./u);
});

test("numeric fidelity preserves complete source forms and refuses changed signs, formats and written numbers", () => {
  const values = cases();
  for (const answer of values.exact_numeric) {
    assert.equal(answer.verification, undefined, answer.text);
    assert.deepEqual(answer.warnings, [], answer.text);
  }
  for (const answer of values.altered_numeric) {
    assert.equal(answer.verification, "numeric_evidence_fallback", answer.text);
  }
});

test("numeric fallback disclosure survives the actual presentation and clipboard paths", () => {
  const answer = cases().wrong79;
  assert.match(scopedAiAnswerText(answer), /numeric.+could not be verified.+withheld/isu);
  assert.match(formatAiAnswerForClipboard(answer), /numeric.+could not be verified.+withheld/isu);
  assert.match(formatAiAnswerForClipboard(answer), /\[\[Atlas\.md\]\]/u);
});

test("all provider execution paths enforce the same numeric guard without retrying", () => {
  const value = runExtraProbe(String.raw`
hits, source = material((MORNING, EVENING))
calls = []
active = {}
def request(endpoint, path, payload):
    calls.append(payload)
    return {'model': 'qwen3:4b-instruct', 'done': True, 'message': {'content': json.dumps(active)}, 'prompt_eval_count': 100, 'eval_count': 30}
bridge._ollama_request = request
bridge._require_consent_granted = lambda *args: None
bridge._validate_ollama_cloud_consent = lambda *args: None
bridge._require_ollama_cloud_ready = lambda *args: None
request_data = {'query': 'What are the marked numbers?', 'provider': 'ollama', 'model': 'qwen3:4b-instruct', 'endpoint': 'http://127.0.0.1:11434'}
answers = {}
for number in ('79', '89'):
    active = {'source_states': [{'claim': f'At Atlas depot, the evening gate uses a green badge marked {number}.', 'citations': ['S1']}], 'model_inference': []}
    answers['legacy' + number] = bridge._fallback_execute(request_data, hits, source, 'sparse', None, [])
    answers['cloud' + number] = bridge._execute_ollama_cloud(request_data, hits, source, 'sparse', None, [])
print(json.dumps({'answers': answers, 'calls': len(calls), 'system': bridge.SYSTEM_PROMPT}))
`);
  assert.equal(value.calls, 4);
  for (const path of ["legacy", "cloud"]) {
    assert.equal(value.answers[`${path}79`].verification, "numeric_evidence_fallback");
    assert.equal(value.answers[`${path}89`].verification, undefined);
    assert.deepEqual(value.answers[`${path}89`].warnings, []);
  }
  assert.match(value.system, /complete evidence\s+sentence or paragraph exactly/iu);
});

test("the guard uses only full transmitted body excerpts and does not serialize its internal material", () => {
  const value = runExtraProbe(String.raw`
body = 'The dose is 8.9 mg.'
block = SimpleNamespace(path='Dose.md', title='The dose is 8.', heading='The dose is 8.', kind='section', text=body, score=1)
source = bridge._block_context('Is the dose 8?', [block])
entry = bridge._block_context_entry(1, block, '[S1]')
cut = source.rindex('> The dose is 8.') + len('> The dose is 8.')
hits = bridge._transmitted_evidence([block], [entry], source, source[:cut])
structured = {'source_states': [{'claim': 'The dose is 8.', 'citations': ['S1']}], 'model_inference': []}
result = SimpleNamespace(structured=structured, provider='ollama', actual_model='qwen3:4b-instruct', usage={}, timing={})
answer = bridge._execute_result(result, hits, source[:cut], 'sparse', None, [], 'Is the dose 8?')
markup = 'Original rate is 89%.\n\n![x](https://example.invalid/x) ![[private]] <img src="https://example.invalid/y">\n' + chr(96) * 3
marked = execute(['Wrong rate is 79%.'], bodies=(markup,))
print(json.dumps({'cut': answer, 'marked': marked, 'serialized': bridge._hit_dict(material((EVENING,))[0][0])}))
`);
  assert.equal(value.cut.verification, "numeric_evidence_fallback");
  assert.match(value.cut.text, /no original body excerpt/iu);
  assert.equal(value.serialized.transmitted_bodies, undefined);
  assert.equal(value.marked.verification, "numeric_evidence_fallback");
  assert.match(value.marked.text, /!\[x\]\(https:\/\/example\.invalid\/x\)/u);
  assert.match(value.marked.text, /!\[\[private\]\]/u);
  assert.match(value.marked.text, /<img src=/u);
  assert.match(value.marked.text, /```/u);
  assert.match(formatAiAnswerForClipboard(value.marked), /generated answer was withheld/iu);
});

test("the answer consumer preserves the optional known verification state and rejects unknown values", async () => {
  const base = cases().wrong79;
  const bridge = new OmdBridge(() => "omd", () => "python3", () => "");
  const payload = { ...base, verification: "numeric_evidence_fallback" };
  Object.assign(bridge, { callPythonBridge: async () => payload });
  const execute = () => bridge.executeAi("/vault", "question", "ollama", "qwen3:4b-instruct", "http://127.0.0.1:11434", false, null, { hybridRetrievalEnabled: false, embeddingModel: "", semanticRerankEnabled: false });
  assert.equal((await execute()).verification, "numeric_evidence_fallback");
  for (const unknown of ["verified", "model_correct", "", null, {}, 1]) {
    payload.verification = unknown as string;
    await assert.rejects(execute(), /invalid AI answer/iu);
  }
  payload.verification = "numeric_evidence_fallback";
  payload.text = "The evening badge is 79.";
  await assert.rejects(execute(), /invalid AI answer/iu);
});
