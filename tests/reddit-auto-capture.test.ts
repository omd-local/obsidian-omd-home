import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const source = "https://www.reddit.com/r/test/comments/abc123/demo/";
const markup = `<html><shreddit-screenview-data data='{"post":{"id":"t3_abc123","type":"text","created_timestamp":1700000000000},"subreddit":{"name":"test"}}'></shreddit-screenview-data>
<div id="t3_abc123-embed-wrapper"><div data-testid="embed-header"><a href="https://www.reddit.com/user/alice/">alice</a></div>
<a id="embed-title" href="${source}?utm_source=embed"><shreddit-embed-title>Demo &amp; useful post</shreddit-embed-title></a>
<div id="t3_abc123-post-rtjson-content"><p>First <strong>paragraph</strong>.</p><p>Last line &lt;code&gt; &amp; text.<br>End.</p></div><button>Read more</button></div></html>`;

function python(code: string, input: unknown): unknown {
  const result = spawnSync("python3", ["-B", "-c", `import json, sys\nimport bridge.omd_home_bridge as bridge\ndata = json.load(sys.stdin)\n${code}`], {
    cwd: fileURLToPath(new URL("../", import.meta.url)),
    input: JSON.stringify(input), encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test("Reddit public embed parser retains the requested title, complete body and real metadata", () => {
  const result = python("print(json.dumps(bridge._parse_reddit_embed(data['markup'], data['source'])))", { markup, source }) as Record<string, unknown>;
  assert.equal(result.title, "Demo & useful post");
  assert.equal(result.author, "alice");
  assert.equal(result.subreddit, "r/test");
  assert.equal(result.created_utc, 1700000000);
  assert.match(String(result.body_html), /First <strong>paragraph<\/strong>\./u);
  assert.match(String(result.body_html), /Last line &lt;code&gt; &amp; text\.<br>End\./u);
  assert.doesNotMatch(String(result.body_html), /Read more|embed-header/u);
});

test("Reddit public embed parser rejects login, wrong posts, missing and incomplete bodies", () => {
  const invalid = ["<html><h1>Log in to Reddit</h1></html>", markup.replaceAll("abc123", "wrongpost"), markup.replace(source, "https://www.reddit.com/comments/wrongpost/"), markup.replace(source, "https://evil.example/comments/abc123/"), markup.replace('id="t3_abc123-post-rtjson-content"', 'id="unrelated"'), markup.slice(0, markup.indexOf("Last line")), markup.replace("First <strong>paragraph</strong>.", "").replace("Last line &lt;code&gt; &amp; text.<br>End.", "")];
  const result = python("errors = []\nfor markup in data['invalid']:\n    try:\n        bridge._parse_reddit_embed(markup, data['source'])\n        errors.append(None)\n    except ValueError as exc:\n        errors.append(str(exc))\nprint(json.dumps(errors))", { invalid, source }) as unknown[];
  assert.equal(result.length, invalid.length);
  assert.ok(result.every((value) => typeof value === "string" && value.length > 0));
});

test("Reddit public embed uses a fixed official host and rejects unsupported or credentialed URLs", () => {
  const sources = [source + "?secret=discard#fragment", "https://redd.it/abc123", "https://www.reddit.com.evil.example/comments/abc123/", "https://user:pass@www.reddit.com/comments/abc123/", "https://www.reddit.com:8080/comments/abc123/", "file:///comments/abc123/", "https://www.reddit.com/login/"];
  const result = python("values = []\nfor source in data:\n    try:\n        values.append(bridge._reddit_embed_url(source))\n    except ValueError:\n        values.append(None)\nprint(json.dumps(values))", sources) as Array<string | null>;
  assert.equal(result[0], "https://embed.reddit.com/r/test/comments/abc123/demo/?embed=true");
  assert.equal(result[1], "https://embed.reddit.com/comments/abc123/?embed=true");
  assert.deepEqual(result.slice(2), Array(5).fill(null));
});

test("Reddit public embed does not silently clip a long post or include page scripts", () => {
  const body = "long body line. ".repeat(12000) + "FINAL BODY SENTINEL";
  const long = markup.replace("First <strong>paragraph</strong>.", body + "<script>do not save this script</script>");
  const result = python("print(json.dumps(bridge._parse_reddit_embed(data['markup'], data['source'])))", { markup: long, source }) as Record<string, unknown>;
  assert.ok(String(result.body_html).includes(body));
  assert.doesNotMatch(String(result.body_html), /do not save this script/u);
});

test("Reddit public embed fetch is bounded, has no cookies and refuses redirects", () => {
  const result = python(`import types, urllib.error
from email.message import Message
download = types.ModuleType('omd._download')
download.max_download_bytes = lambda: 1024
reddit = types.ModuleType('omd.reddit')
reddit.UA = 'omd-test'
omd = types.ModuleType('omd')
omd.__path__ = []
omd.reddit = reddit
sys.modules.update({'omd': omd, 'omd.reddit': reddit, 'omd._download': download})
reads = []
class Response:
    def __init__(self, length, payload):
        self.headers = Message()
        self.headers['Content-Length'] = str(length)
        self.payload = payload
    def __enter__(self): return self
    def __exit__(self, *_args): pass
    def read(self, size):
        reads.append(size)
        return self.payload[:size]
class Opener:
    def __init__(self, mode): self.mode = mode
    def open(self, request, timeout):
        assert request.full_url == 'https://embed.reddit.com/r/test/comments/abc123/demo/?embed=true'
        assert request.get_header('Cookie') is None
        assert timeout == 30
        if self.mode == 'header': return Response(2000, b'')
        if self.mode == 'stream': return Response(0, b'x' * 2000)
        raise urllib.error.HTTPError(request.full_url, 403, 'private raw reason SECRET', None, None)
errors = []
for mode in ['header', 'stream', 'http']:
    bridge.urllib.request.build_opener = lambda handler: Opener(mode)
    try:
        bridge._fetch_reddit_embed(data)
        errors.append(None)
    except ValueError as exc:
        errors.append(str(exc))
redirect = bridge._NoRedirectHandler().redirect_request(None, None, 302, '', {}, 'https://evil.example/')
print(json.dumps({'errors': errors, 'reads': reads, 'redirect': redirect}))`, source) as { errors: string[]; reads: number[]; redirect: unknown };
  assert.match(result.errors[0], /size limit/u);
  assert.match(result.errors[1], /size limit/u);
  assert.match(result.errors[2], /HTTP 403/u);
  assert.doesNotMatch(result.errors.join(" "), /SECRET/u);
  assert.deepEqual(result.reads, [1025]);
  assert.equal(result.redirect, null);
});

test("Reddit embed adapter reuses OMD capture metadata/options and always restores the engine converter", () => {
  const result = python(`import tempfile, types
from pathlib import Path
omd = types.ModuleType('omd')
omd.__path__ = []
reddit = types.ModuleType('omd.reddit')
original = lambda *args, **kwargs: 99
reddit.convert_url = original
reddit.resolve_share_url = lambda source: data['source']
reddit._html_fragment_to_markdown = lambda body: body
reddit.RedditPost = lambda **fields: types.SimpleNamespace(**fields)
reddit.markdown_for_post = lambda post, source: '# ' + post.title + '\\n' + post.selftext + '\\n' + source
io = types.ModuleType('omd._io')
io.write_atomic = lambda output, text: output.write_text(text)
capture = types.ModuleType('omd.capture')
events = types.SimpleNamespace(configure=lambda enabled: None)
omd.reddit, omd.capture, omd._events = reddit, capture, events
sys.modules.update({'omd': omd, 'omd.reddit': reddit, 'omd.capture': capture, 'omd._io': io})
calls = []
bridge._fetch_reddit_embed = lambda source: bridge._parse_reddit_embed(data['markup'], source)
with tempfile.TemporaryDirectory() as root:
    output = Path(root) / 'post.md'
    def capture_one(source, vault, **options):
        calls.append({'source': source, 'options': options})
        assert reddit.convert_url is not original
        assert reddit.convert_url(source, output) == 0
        return types.SimpleNamespace(return_code=0, output_path=output)
    capture.capture_one = capture_one
    request = {'source': data['source'], 'vault': root, 'tags': ['test'], 'polish_md': False, 'model': 'chosen-model', 'host': 'http://localhost:11434'}
    path = bridge._capture_reddit_embed(request)
    saved = output.read_text()
    restored_after_success = reddit.convert_url is original
    share = 'https://www.reddit.com/r/test/s/ShareToken'
    bridge._capture_reddit_embed({**request, 'source': share, 'polish_md': True})
    def broken(*args, **kwargs): raise ValueError('Save failed')
    capture.capture_one = broken
    try: bridge._capture_reddit_embed(request)
    except ValueError: pass
    restored_after_failure = reddit.convert_url is original
    print(json.dumps({'calls': calls, 'saved': saved, 'restored': [restored_after_success, restored_after_failure], 'path_matches': path == str(output)}))`, { markup, source }) as { calls: Array<{ source: string; options: Record<string, unknown> }>; saved: string; restored: boolean[]; path_matches: boolean };
  assert.equal(result.calls[0].source, source);
  assert.deepEqual(result.calls[0].options, { tags: ["test"], polish_md: false, polish_md_model: "chosen-model", polish_md_host: "http://localhost:11434" });
  assert.equal(result.calls[1].source, "https://www.reddit.com/r/test/s/ShareToken");
  assert.equal(result.calls[1].options.polish_md, true);
  assert.match(result.saved, /First <strong>paragraph<\/strong>/u);
  assert.match(result.saved, /Captured automatically/u);
  assert.deepEqual(result.restored, [true, true]);
  assert.equal(result.path_matches, true);
});
