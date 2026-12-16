# Source metadata and time contract

This describes the current OMD Home intake behavior. It is a compatibility reference, not a migration: existing notes, article bodies, highlights, custom properties and engine sidecars keep their own formats.

## The minimum Inbox contract

For a Markdown note outside the legacy `Inbox/` folder, set:

```yaml
omd_home_status: inbox
```

OMD Home reads this from Obsidian's metadata cache. The exact lowercase value `inbox` includes the note regardless of its folder. `reviewed` excludes it, including notes inside `Inbox/`. With neither recognized value, the legacy `Inbox/` folder remains a fallback. A source URL by itself does not enroll a note in Inbox.

| Property | Required for Inbox? | Meaning |
| --- | --- | --- |
| `omd_home_status` | Yes for explicit adoption outside legacy `Inbox/` | OMD's workflow state, currently `inbox` or `reviewed`. It is not source content or a processing job state. |
| `source_url` | No | Original page reference, when the producer has one. Its presence does not authorize a network request. |
| `captured_at` | No | When the producer saved this capture, not the article's publication time or a later edit. New producers should use an ISO 8601 datetime with `Z` or a numeric offset. |
| `capture_method` | No | Producer provenance when available, such as `pasted_text` or `web_clipper`. Existing engine notes may omit it. Unknown values do not prevent Inbox inclusion. |

Do not require all four properties to read old notes. Do not infer a URL, invent a capture timestamp, rename custom legacy fields or add an engine sidecar to a browser clip just to make the formats match. Local-file captures may use a local source path instead of a URL.

Implementation: [Inbox state](../src/inbox.ts), [Home metadata snapshot](../src/home-note-list.ts), [capture handoff](../src/main.ts).

## What the intake routes actually produce

| Route | Source metadata | Original content and behavior |
| --- | --- | --- |
| OMD engine URL Capture | The locally sampled `0.3.0b4` output has `source_url`, `captured_at`, `source_type`, title and tags. It has neither `capture_method` nor `omd_home_status`. Home marks the successful output `inbox` during capture handoff. Other engine versions and adapters may include additional metadata. | The engine fetches the user-submitted URL and writes its generated Markdown and `.omd.json` sidecar. Home does not convert this into a browser-clip schema. Capture options determine additional processing. |
| Reddit pasted-text save | Current Home code writes `source_url`, `captured_at`, `capture_method: pasted_text`, `source_type: reddit`, `network_fetch: false` and `omd_home_status: inbox`. | Saves only the supplied text, with a provenance notice and source link. It normalizes line endings and trims outer whitespace on initial save; it does not fetch the post or imply all comments were obtained. |
| Web Clipper compatibility candidate | The PR #29 template supplies `source_url`, `captured_at`, `capture_method: web_clipper` and `omd_home_status: inbox`. These are that template's properties, not global required fields. | Web Clipper saves the browser extraction and a Highlights section when supplied. Home recognizes its Inbox status; it does not re-fetch its URL or automatically run AI. Browser extraction quality and available highlights depend on the clip. |

Web Clipper is an independent candidate here: [PR #29](https://github.com/omd-local/obsidian-omd-home/pull/29), [template pinned to candidate commit 5a7403a](https://github.com/omd-local/obsidian-omd-home/blob/5a7403a05426bf75cc99220f48b8ee70b5606292/docs/web-clipper/omd-home.json). This document does not assume its guide or template has merged into `main`.

An ordinary **Review** opens the note and an idle review pane. It does not begin Capture, read the source URL, generate suggestions or write the note. Suggestion generation, applying selected suggestions and **Done reviewing** are separate user actions. Completing review changes workflow status; native Obsidian frontmatter processing can reformat YAML, so byte-for-byte frontmatter preservation is not promised. Source bodies and highlights must remain intact unless the user explicitly selects a content-editing action.

Implementation: [Reddit save](../src/reddit-capture.ts), [Review controller](../src/enrichment/controller.ts). The pure [capture status updater](../src/inbox.ts) limits metadata changes to the status field and preserves body text. For notes with existing frontmatter, uniform LF or CRLF line endings are preserved; when a status change is needed in a note mixing LF and CRLF, the updater normalizes the note to CRLF. An already-correct status leaves the original bytes unchanged. This is not a byte-for-byte body guarantee for mixed line endings.

## Capture time is not modification time

| Value | Current meaning and use |
| --- | --- |
| Note `captured_at` | Producer's capture time. Home uses a reliable value for Inbox display and ordering without overwriting the source property. Numeric values are interpreted as epoch **milliseconds**; parsed `Date` objects and datetime strings beginning `YYYY-MM-DDT` are also accepted for compatibility. |
| Note file `stat.ctime` | Filesystem creation-time fallback if `captured_at` is absent, invalid, nonpositive or more than 24 hours ahead of the refresh time. It is not proof of the original capture time: copying or syncing files can change filesystem metadata. Home currently labels this fallback as captured time. |
| Note file `stat.mtime` | File modification time. Recent uses it. Inbox uses it only when neither reliable capture time nor creation time is available, labeled updated. A modification can come from sync or a filesystem operation, not just a human edit. |
| Engine sidecar `created_at` / `updated_at` | Engine manifest lifecycle metadata. Home's Inbox time calculation does not read these fields; they must not silently replace note `captured_at` or calendar sync times. |

New producers should include a timezone to avoid machine-local interpretation. Existing timezone-less datetime strings retain current parsing behavior; this change does not rewrite them. Equivalent `Z` and offset timestamps represent the same instant for ordering. Home display uses JavaScript millisecond precision, while the original stored string can retain finer precision.

The generated engine Source callout has a separate [time renderer](../src/captured-time-display.ts). It accepts an explicit timezone and changes only the matching generated callout display, preserving its source timestamp. Arbitrary browser-clip paragraphs and highlights are not rewritten into that callout format.

## Calendar clocks have separate responsibilities

Calendar notes are event records, not captures. Do not copy their event times into `captured_at` or collapse their sync fields into one generic updated time.

| Runtime value | Persisted property / source | Meaning |
| --- | --- | --- |
| `start` / `end` | `start` / `end` | When the event happens. These include the event's time offset; they are unrelated to when the note was captured or synced. |
| `occurrenceDate` | `apple-occurrence-date` | Identifies a particular recurring occurrence as reported by the calendar bridge. It is not a last-modified timestamp and can differ from a moved occurrence's current start. |
| `externalStartHint` | Runtime only | Original start hint used to locate an occurrence before an edit moves it. It is not another persisted modification date. |
| `vaultModifiedAt` | Runtime from the note's `stat.mtime` | Observed vault-file modification time. Event-note serialization does not persist a duplicate `vault-modified-at` field. |
| `externalModifiedAt` | `calendar-modified-at` | External calendar item's reported modification time. It is separate from the event start and vault-file modification time. |
| `lastSyncedAt` | `last-synced-at` on linked notes | When OMD last recorded synchronization of the linked record. It does not mean the event last happened or that either side was last edited then. |
| `syncHash` | `sync-hash` on linked notes | Baseline of synchronized event fields. Change and conflict classification compare event-field hashes; timestamps alone do not choose a winner. |

The [event-note serializer/parser](../src/event-note.ts) and [calendar sync rules](../src/calendar-sync.ts) retain these distinctions. A source capture's `omd_home_status` describes Inbox review, while a calendar note's `sync-state` describes synchronization. Neither substitutes for the other.

## Verification boundary

The [cross-route regression tests](../tests/source-metadata-compatibility.test.ts) execute the current Inbox/Home functions, status updates, calendar serializer and record parser, and actual Review controller with network, Capture, AI and vault writes forbidden. They cover missing optional metadata, old custom fields, offset/Date/epoch capture times, fallback times and original body/highlight preservation.

The engine fixture derives from a successful loopback-only synthetic article capture using the locally installed `omd 0.3.0b4`. Its URL and date are sanitized/fixed; it does not certify b6 or a later engine. The Clipper fixture models the pinned candidate's rendered properties and content; it does not run the browser extension. Fixtures decode only their documented simple YAML subset. Native Obsidian metadata parsing, real browser clipping and third-party extraction remain separate native acceptance checks. Raw run logs and engine sidecars are kept outside this public repository.
