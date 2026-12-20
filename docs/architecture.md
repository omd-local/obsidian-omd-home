# OMD Home: modules and data flow

This is a map of the existing desktop implementation, not a new extension API.
Markdown files are the durable vault records. Linked Calendar events also have
external state; neither copy silently wins a simultaneous edit. Start with the
[installation guide](getting-started-mac.en.md) and the
[privacy disclosures](../README.md#privacy-and-failure-boundaries) for user setup.

## Modules

```mermaid
flowchart LR
    UI["Obsidian desktop plugin\nTypeScript / JavaScript + Node APIs"]
    VAULT["Vault Markdown\nnotes, properties and event records"]
    OMD["Separately installed OMD CLI\nsource conversion and local media tools"]
    PY["Bundled Python bridge\nusing the installed OMD Python environment"]
    LOCAL["Local Ollama\nloopback HTTP"]
    CLOUD["Selected hosted AI provider\nanswer content requires per-request approval"]
    SWIFT["Separately built Swift helper\nJSON over a child process"]
    EK["Apple EventKit\nmacOS Calendar accounts"]
    WEB["Submitted URL and related resources"]
    CLIP["Official Web Clipper\ncompanion template is a PR #29 candidate"]
    UI <-->|"Obsidian vault APIs"| VAULT
    UI -->|"Capture"| OMD
    OMD -->|"URL input"| WEB
    OMD -->|"converted output"| VAULT
    UI -->|"local retrieval and AI requests"| PY
    PY --> LOCAL
    PY -->|"approved answer"| CLOUD
    UI -->|"readiness, model checks and local writing"| LOCAL
    UI <-->|"Calendar commands and results"| SWIFT
    SWIFT <--> EK
    CLIP -.->|"candidate Markdown handoff"| VAULT
```

The plugin owns the interface and operation lifecycle. The bundled Python
bridge calls the independently installed OMD package; it is not a second engine
installation. Subprocess arguments and UTF-8 JSON connect these modules.
Tools run with the user's permissions. Direct execution with `shell: false`
does not sandbox them. Release 0.2.5 inherits the parent environment.
The development build [selects variables by operation](../src/process-environment.ts).
The Calendar helper and macOS app opener get desktop settings. The OMD bridge
adds tool settings, passes proxy and certificate settings for network operations,
and limits API keys to the selected provider's credential operations, model
checks and approved answers. The bridge validates the approval before sending
evidence. This filtering does not restrict access to OS credential stores.

## Operation boundaries

| Entry and trigger | Reads and writes | Network and recovery |
| --- | --- | --- |
| Enable/open Home; setup checks | Reads settings and vault metadata; builds views. Startup can probe installed tools/local models; configured Calendar integration may refresh on startup. No capture or answer is implied by a readiness check. | Local Ollama checks use loopback HTTP. Explicit provider setup can contact that provider for readiness/catalog checks without sending answer evidence. Missing tools/models surface setup guidance; unrelated note features remain usable. |
| **Capture URL or file** | OMD reads the submitted source and creates converted Markdown/associated output in the vault. A local-file capture does not scan its neighboring files. Selected optional Capture writing actions use the local model. | URL conversion contacts the source and related media/resources. Configured social cookies are for their matching source route, not AI providers. Failures retain recovery guidance and **Retry capture**; cancellation stops plugin-owned work. |
| Open a note or **Review** | Opens the existing Markdown and an idle review pane. **Done reviewing** changes Inbox status. It does not automatically fetch the source URL or generate suggestions. | No source fetch or AI generation is part of this review entry point. A metadata/view refresh is distinct from background setup probes. |
| **Generate suggestions**, **Improve formatting**, or optional Capture writing actions | Reads bounded note/context data for local processing. Generation previews and Apply guards control note changes; partial Apply failures are reported separately from success. | Local writing uses loopback Ollama, without a hosted-answer fallback. Missing/incompatible models point to independent setup. Reopen and inspect the current note after an incomplete Apply rather than blindly replaying it. |
| Ask the vault | Local retrieval reads/indexes relevant vault content. The answer is displayed; it does not automatically rewrite source notes. | Local mode uses Ollama. Hosted mode requires provider opt-in, then approval of the destination/model/question/evidence preview for each answer. Cancel sends no answer evidence; expired or changed approval requires a new preview. An error after sending may still mean the approved evidence reached the provider. |
| Optional audio Capture / **Review transcript** | The engine reads audio and may create temporary files. Transcript review also caches an audio copy in the plugin's vault configuration directory. | Opening transcript review may fetch media from the source recorded in `.omd.json` with matching configured site cookies before applying edits. Speech models are installed separately. Interrupted cleanup can leave audio copies. Follow the [cache disclosure](../README.md#privacy-and-failure-boundaries) before deleting stale sessions. |
| Calendar refresh, **Save**, **Sync**, conflict choice or explicit recovery | Swift reads/writes through EventKit. Normal display and synchronization use selected calendars. Conflict handling rechecks both copies; chosen writes also require a writable Calendar. | The helper uses system Calendar accounts; those accounts can synchronize through their own services. Permission/setup failures pause the operation. An uncertain write result must be checked through Sync before another create attempt. |

**Calendar permission is broader than the selection controls.** The helper
requests EventKit Full Access and lists calendar names/sources so the user can
choose. macOS does not enforce OMD's per-calendar selection. Safety lookups can
inspect a saved event identifier after an event moves to an unselected calendar;
explicit **Recreate** recovery searches a bounded time window across calendars
to avoid creating a duplicate. These checks do not authorize synchronization
writes to an unselected calendar. Full Access also does not make a read-only
subscription writable. See [Calendar setup](getting-started-mac.en.md#11-optional-apple-calendar).

**Web Clipper handoff is a separate candidate.** The template and guide in
[PR #29](https://github.com/omd-local/obsidian-omd-home/pull/29) hand ordinary
Markdown to the existing Inbox; they are not an OMD browser extension or an
automatic URL re-capture route. That PR's full browser-to-native acceptance is
not established by this architecture document. Its proposed article/highlight
preservation and no-automatic-AI behavior require that separate acceptance.

## Installation and extension decisions

The Community plugin files supply the interface and bundled bridge source.
Users independently install OMD, its Python environment/media tools, Ollama,
models, and the optional EventKit helper. The plugin can display/copy commands
or open guides; it does not install or update these dependencies. Local-first
does not mean every operation is offline: submitted webpages, optional hosted
answers, account synchronization and source-linked assets have different
network paths.

For a new integration, first identify the concrete user workflow, whether a
public API already provides it, permissions, read/write scope, network
destinations, consent, licensing and failure recovery. Reuse the current
Markdown and bridge contracts before adding a package or protocol. A direct
Apple private-database reader, universal adapter SDK or second source-of-truth
database is not part of this design.

## Source map and verification

- [Lifecycle and Calendar coordination](../src/main.ts): `onload`,
  `refreshExternalCalendars`, `readFreshExternalEvent`, `recreateCalendarEvent`.
- [OMD process/Python boundary](../src/omd-bridge.ts) and
  [Python dispatch](../bridge/omd_home_bridge.py).
- [EventKit bridge](../src/eventkit-bridge.ts),
  [Swift commands](../eventkit-helper/Sources/omd-eventkit/main.swift) and
  [sync classifications](../src/calendar-sync.ts).
- [Review controller](../src/enrichment/controller.ts),
  [Inbox identification](../src/inbox.ts) and
  [local Ollama transport](../src/ollama-local-client.ts).

Source checks and native acceptance are separate. Use the
[testing guide](testing.md) and [release checklist](release-checklist.md); keep
raw screenshots, personal vault content and individual acceptance records
private. This document changes no runtime behavior and certifies no unexecuted
Calendar or browser workflow.
