# Calendar boundary acceptance

Use this plan for changes to the optional macOS Calendar integration. Basic
Capture and vault-only events do not require Calendar access. Keep actual
screenshots, account names, Calendar identifiers, notes and test results in
private QA storage; public changes should contain synthetic fixtures only.

## What each check proves

| Layer | Command / environment | Proves | Does not prove |
| --- | --- | --- | --- |
| JavaScript regression | `node --experimental-strip-types --test tests/calendar*.test.ts tests/eventkit*.test.ts` | Sync decisions, conflict/recovery controls, bridge validation; some helper checks inspect source text | Obsidian rendering, TCC permission, EventKit persistence or account behavior |
| Safe native check | `sh scripts/calendar-native-checks.sh` on macOS | Compiled **production** date parsing, DST boundaries, exclusive all-day End, EventKit span enums and recovery markers | Reading/saving an event, recurrence persistence, Calendar permission or native Obsidian UI |
| Helper build | `sh scripts/build-eventkit.sh` | The production helper builds, signs locally and answers `version` without opening a Calendar store | Permission or Calendar read/write success |
| Native matrix below | Disposable macOS test account + clean Obsidian vault + actual helper | Permission, persistence, recurrence, UI and recovery behavior for that exact build/account | Other OS, provider or helper versions |

The safe native runner disables only the production `@main` entry point in a
temporary copy, then compiles the unchanged helper functions with its test entry
point. It never constructs `EKEventStore`, requests permission, or reads/writes
Calendar data. Its JSON explicitly reports persisted Calendar acceptance as
**NOT RUN**. A passing regex or pure-function check must not be recorded as a
passing native matrix row.

For a native mode-switch check, run `sh scripts/calendar-native-checks.sh --unsaved-events`.
This optional run constructs an EventKit store and exercises the production setters
on an unsaved synthetic event. It does not request access, query calendars or save
events. The [Skydive retest guide](calendar-retest-zh.md) covers the persisted N03
round trips and the N09 user-visible recovery prompt.

## Prepare an isolated native environment

1. Use a dedicated macOS test account or disposable Mac with **no personal,
   work, Google or Outlook accounts**. A separate vault alone does not isolate
   the system Calendar database or its authorization. Do not reset TCC or change
   the primary user's Calendar permissions for this test. Separate macOS users
   do **not** isolate the machine-wide time zone. Change zones only on a dedicated
   test Mac in an explicitly managed session; record the original zone and
   restore it afterward. Otherwise leave that zone's cases **NOT RUN**.
2. Install the candidate into a new vault, following
   [candidate identity and checksum checks](first-install-beta.md#optional-test-a-ci-candidate).
   Save its `build-info.json`, checksums, source/tested commit, plugin/Obsidian/macOS
   versions, chip and current time zone privately. For a Release use its tag and
   asset hashes. Build the helper from that **same** commit/tag, following
   [Calendar setup](getting-started-mac.en.md#11-optional-apple-calendar).
3. Run the safe native command above. Separately run `sh scripts/build-eventkit.sh`
   from the checked-out source. Keep `dist/omd-eventkit version` and its SHA-256
   with the private record; protocol must be **3**. Only `version` is safe before
   choosing to grant Calendar access.
4. In the test account's Calendar app, create two disposable writable calendars,
   **OMD QA A** and **OMD QA B**. Use local calendars where available, or a
   dedicated test account. Do not use a personal calendar as a substitute.
5. Generate synthetic files in a new directory (this only writes files):

   ```sh
   sh scripts/calendar-native-fixtures.sh /tmp/omd-calendar-qa-fixtures
   ```

   If that directory already exists, choose another name; the command refuses
   to overwrite it. In Calendar, use **File → Import** to put `boundaries.ics`
   and `recurrence.ics` into **OMD QA A**, and `scope-b.ics` into **OMD QA B**.
   Check the destination before confirming each import. Import each file once;
   an imported duplicate invalidates the duplicate-count checks.
6. In Obsidian open **Settings → OMD Home → Calendar**. Check the installed
   helper (or **Advanced Calendar helper → Helper override**) and read the
   permission explanation. **Before granting access for the first time**, select
   **Check helper** (**Refresh calendars** if the helper is already checked).
   This checks the protocol, then attempts to read calendars and may show the
   system authorization prompt. Decline that prompt (CAL-N06 initial denial).
   Record actionable guidance, no success message or Calendar write, and that
   vault-only Create event still works. If this account is already approved,
   mark initial denial **NOT RUN** and use a fresh unapproved test account; do
   not reset existing permissions.
7. Only after recording initial denial, open the test account's **System Settings
   → Privacy & Security → Calendars** and allow the entry actually shown for the
   tested app/helper. Record its displayed identity. Return to **Refresh calendars**,
   enable **OMD QA A**, leave **OMD QA B** disabled, and set **Default calendar**
   to **OMD QA A**.
8. Run **OMD Home: Open calendar** from **⌘P**. Use **Sync**, or the command
   **OMD Home: Sync linked calendar events**. Use the date navigation arrows to
   reach a fixture's month; use the week/day view to inspect times. Normal event
   queries cover three months before today through one year ahead, extended for
   linked notes. The supplied DST fixtures are in **2027**; if repeating this
   plan outside that window, adjust the synthetic dates to the tested zone's
   transition dates or first create a linked event at the earlier date to extend
   the window. Merely navigating the month does not widen the fetch window.

Calendar names are listed so users can choose them. Selection controls normal
event display and sync; it is not a macOS permission boundary. Recovery can look
up a previously linked event by identity, including after it was moved. System
Full Access is broader than the selected calendars and has no read-only grant.
See [Apple's EventKit access guidance](https://developer.apple.com/documentation/eventkit/accessing-the-event-store).

## Record each result

Copy the following matrix into **private** QA records. Start every native row as
**NOT RUN**; change to **PASS**, **FAIL**, or **BLOCKED** only after execution.
Record actual vs expected values, both apps' event counts and any unexpected
notification. A missing account capability (for example no read-only calendar)
is **NOT RUN**, not PASS. Keep native and automated evidence separate.

| ID | Boundary | Initial native status |
| --- | --- | --- |
| CAL-N01 | Selected calendars and basic linked write | NOT RUN |
| CAL-N02 | DST timed spring-forward and repeated hour | NOT RUN |
| CAL-N03 | DST all-day exclusive dates and round trip | NOT RUN |
| CAL-N04 | Recurrence: this occurrence, including a moved occurrence | NOT RUN |
| CAL-N05 | Recurrence: future protocol span / external series changes | NOT RUN |
| CAL-N06 | Permission denial, revocation and restoration | NOT RUN |
| CAL-N07 | Conflict, another edit while choosing, and a later conflict | NOT RUN |
| CAL-N08 | Read-only subscribed calendar and note-only writes | NOT RUN |
| CAL-N09 | Unknown write result and recovery without duplicates | NOT RUN |

## CAL-N01: selection and baseline

1. Confirm **OMD QA A** events appear and `OMD QA unselected calendar B` does
   not. In Settings toggle B on, return to the same month and confirm it appears;
   toggle B off and confirm it disappears. The current date/view must stay put.
2. Run **OMD Home: Create event**. Enter title `OMD QA linked baseline`, Start
   `2027-01-06 14:00`, End `2027-01-06 15:00` in the device's local time,
   and **Destination → Vault + OMD QA A**. Select **Save** once.
3. Find exactly one matching event in the system Calendar and one event note in
   the vault's configured Events folder. Open the note in Source mode: preserve
   its body and identity/sync fields for the later conflict cases.
4. Select **Sync** twice, close/reopen OMD calendar and restart Obsidian. Confirm
   one event/note remains, time/title agree, and no hidden automatic AI/Capture
   activity appears. Record the baseline counts.

## CAL-N02: timed events across DST

Do not change the primary Mac's time zone; a separate macOS user does not isolate
that machine-wide setting. These fixtures have fixed UTC instants; inspect their
offsets in the test note/helper output. For a local wall-clock UI check, use a
dedicated test Mac explicitly managed for **America/Los_Angeles**, recording its
original zone and restoring it afterward. Without that environment, mark the
zone-specific native case **NOT RUN**. Comparing equivalent local instants in
another zone does not replace that zone's persisted acceptance.

| Fixture title | Start | End | Elapsed |
| --- | --- | --- | --- |
| OMD QA LA spring timed | `2027-03-14T01:30:00-08:00` | `2027-03-14T03:30:00-07:00` | 1 hour |
| OMD QA LA fall repeated hour | `2027-11-07T01:30:00-07:00` | `2027-11-07T01:30:00-08:00` | 1 hour |

1. Open each fixture in OMD and Calendar; compare the actual instants and local
   displays. The two fall `01:30` values are distinct instants, not a zero-length
   event. Do not re-enter an ambiguous wall-clock value just to inspect it.
2. Change only **Title**, select **Save**, then **Sync**. Verify both instants and
   the 1-hour duration remain unchanged after restart. Changing a title must not
   silently choose a different offset or turn the event into all-day.
3. On a separate disposable linked event, set End before/equal to Start.
   **Save** must show a clear range error, keep the editor/draft and leave both
   persisted copies unchanged. Record the message and actual timestamp values.

## CAL-N03: all-day dates across DST

| Fixture | Start date | Exclusive End | Zone for the DST case |
| --- | --- | --- | --- |
| OMD QA LA spring all-day | `2027-03-14` | `2027-03-15` | America/Los_Angeles (23h) |
| OMD QA LA fall all-day | `2027-11-07` | `2027-11-08` | America/Los_Angeles (25h) |
| OMD QA NZ fall all-day | `2027-04-04` | `2027-04-05` | Pacific/Auckland (25h) |
| OMD QA NZ spring all-day | `2027-09-26` | `2027-09-27` | Pacific/Auckland (23h) |

1. On the dedicated test Mac configured for each relevant zone, open the fixture.
   Record/restore the machine's original zone; without that managed environment,
   leave the zone's case **NOT RUN**. Confirm **All day** is on, it occupies exactly
   the intended day, and **End** is the next date.
2. Change only its title and **Save**. Sync/restart; verify Apple Calendar still
   shows one day and any linked Markdown uses the exact date-only strings above,
   with `all-day: true`. Never expect a fixed 24-hour duration for these days.
3. Create a linked timed event before midnight and toggle **All day** on. Confirm
   its date range is valid, End is explained as exclusive and Save preserves
   the intended dates. Toggle off on a disposable copy and check the local-time
   controls/zone hint again. Equal Start/End must be rejected before any write.
4. Record untested zones separately. Native Foundation checks for both zones do
   not replace a persisted round trip in each zone.

## CAL-N04: recurring event, this occurrence

1. In January/February 2027, confirm `OMD QA recurrence this` has six weekly
   occurrences (Jan 5, 12, 19, 26, Feb 2, 9 at `21:00Z`; local dates may differ).
   Take a synthetic baseline of title, time and count for all six.
2. Open the **third** occurrence in OMD, change only its title to `OMD QA this 3`,
   and **Save**. Only that occurrence may change; the preceding/following five
   retain their titles/times. Do not expect a series-selection dialog in OMD.
3. Move that occurrence by 30 minutes in Calendar, choosing only this occurrence
   in Apple's dialog if shown. Sync OMD, reopen the moved occurrence and change
   its title again. Check that OMD targets the moved occurrence using its original
   occurrence identity/current start; it must neither recreate a missing event
   nor affect a neighbor. Repeat Sync; no extra occurrence should appear.

## CAL-N05: recurring future events

OMD's current editor and its shipped write flows use **this occurrence**. It has
no **This and future** UI. The helper/bridge's `future` span is a protocol feature;
test it separately rather than promising a nonexistent control. Apple's spans
are defined in [EKSpan](https://developer.apple.com/documentation/eventkit/ekspan).

**External-import check:** In Calendar, edit the third occurrence of `OMD QA
recurrence future` using Apple's future-events choice (wording varies by macOS).
Sync OMD and verify that the first two stay unchanged and the third and later
instances reflect Calendar. Preserve their six occurrence counts and identities.
This proves import of the changed series, not OMD's future-write protocol.

**Protocol-write check (developer, test account only):** Before any external edit,
use the exact built helper and the dedicated **OMD QA A** identifier. Save its
bounded `events` response privately and extract exactly the third future fixture:

```sh
(
set -eu
qa_helper='/absolute/path/to/tested/omd-eventkit'
qa_calendar_id='identifier-of-OMD-QA-A-in-the-test-account'
qa_records='/absolute/path/to/private/qa-records'
"$qa_helper" events --start 2027-01-01T00:00:00Z --end 2027-03-01T00:00:00Z \
  --calendars "$qa_calendar_id" > "$qa_records/events-before.json"
python3 - "$qa_records/events-before.json" "$qa_records/future.json" <<'PY'
import json
import sys
from datetime import datetime
from pathlib import Path

events = json.loads(Path(sys.argv[1]).read_text())["events"]
wanted = datetime.fromisoformat("2027-01-19T23:00:00+00:00")
matches = [event for event in events
           if event["title"] == "OMD QA recurrence future"
           and datetime.fromisoformat(event["start"].replace("Z", "+00:00")) == wanted]
if len(matches) != 1:
    raise SystemExit("Expected one unchanged third occurrence; stop and reset this fixture")
event = matches[0]
if not (event.get("appleItemId") and event.get("occurrenceDate") and event.get("externalModifiedAt")):
    raise SystemExit("Missing occurrence identity/version; stop before writing")
event["title"] = "OMD QA future 3 onward"
Path(sys.argv[2]).write_text(json.dumps(event))
PY
"$qa_helper" upsert --span future --start-hint 2027-01-19T23:00:00Z \
  < "$qa_records/future.json" > "$qa_records/future-result.json"
)
```

Choose/create `qa_records` privately beforehand; stop if any placeholder is still
present. Re-query the same bounded range, then check Calendar/OMD: first two
unchanged, third onward renamed, six occurrences total. Re-import a clean fixture
in a fresh disposable calendar before doing the external-import check; do not
overlay repeated series imports. Record both subchecks independently. Do not run
`--span future` for the ordinary OMD UI test.

## CAL-N06: permission denial, revocation and restoration

1. Preserve the initial denial result from preparation step 6, which must run
   **before** the first grant. If it was skipped and the account is already
   approved, mark this subcheck **NOT RUN** and use a fresh unapproved test
   account; do not reset permissions to manufacture a first-run state.
2. In that same test account's **System Settings → Privacy & Security → Calendars**,
   allow the entry macOS actually shows for the tested app/helper. Record its
   displayed identity; do not assume it is always named OMD Home. Return to
   **Refresh calendars**, select QA A and verify the existing baseline once.
3. Leave a linked event editor open. Revoke that entry's Calendar access in the
   test account, return to OMD, edit Title and select **Save**. Then run **Sync**.
   Expect an actionable denial/recovery state; the note must remain, Apple must
   not be overwritten, and OMD must not report an authoritative successful sync.
4. Restore access, **Refresh calendars**, reselect QA A if needed and **Sync**.
   Open the affected event; use **Retry full sync** if shown. Verify current data
   is re-read before editing resumes, no duplicates appear and unrelated vault
   notes remain intact. A fresh process or Obsidian restart may be necessary
   after TCC changes; record it rather than resetting global permissions.

## CAL-N07: conflict and further edits

1. Use the baseline linked event. Edit its note's `title` property in Source mode
   to `OMD QA note v1`, preserving all other metadata/body. Separately change the
   Calendar title to `OMD QA calendar v1`. Run **Sync**, open the event and verify
   the two versions plus **Use note version**, **Use calendar version**, **Cancel**.
2. Keep this conflict dialog open. In Calendar, change title again to
   `OMD QA calendar v2` and wait until Calendar saves it. Select **Use note version**
   in the stale dialog. OMD must revalidate/reject stale input or present the
   newer conflict; it must not silently overwrite v2 using the old snapshot.
3. Sync/open the latest conflict. Choose one version, then Sync again. Both copies
   must agree and return to a clean baseline, with one event/note.
4. Edit the note to `OMD QA note v3` and Calendar to `OMD QA calendar v3`.
   Sync; a **new** conflict must appear. Resolve using the opposite choice and
   verify both sides again. Also reopen an editor, modify the Calendar copy before
   **Save**, and confirm stale normal saves are blocked rather than forced.
5. **Cancel** one conflict and restart. Both versions and the note body must
   remain available; cancellation must not silently resolve or detach the link.

## CAL-N08: a genuinely read-only calendar

1. In the isolated account, serve only the synthetic fixture folder locally:

   ```sh
   python3 -m http.server 8765 --bind 127.0.0.1 --directory /tmp/omd-calendar-qa-fixtures
   ```

   In Calendar use **File → New Calendar Subscription** and enter
   `http://127.0.0.1:8765/read-only.ics`; keep it local to this test account. If
   Calendar cannot subscribe to loopback on this OS, use an independently
   provided read-only **test** calendar and record the setup. An imported `.ics`
   in a writable calendar does **not** test read-only behavior.
2. **Refresh calendars**, enable the subscription and verify **Read only**.
   It must not appear in **Default calendar**. Open its test event: editable
   fields and Calendar Save/Delete actions must be unavailable.
3. Select **Create note** under **Create linked vault note**. Confirm a vault note
   is created while the subscribed event is unchanged. Sync twice; no Calendar
   writes, duplicates or false permission success should occur.
4. Edit the note locally. Sync and check for explicit read-only/recovery guidance,
   with no attempted replacement of the source event. **Detach** may keep a
   vault-only note after its confirmation; it must not modify the subscription.

## CAL-N09: unknown write result

Use the executable transport fault tests described by the bridge-fault change
alongside this native case. A timeout/invalid-output fixture proves the transport
decision; it cannot prove an actual EventKit commit. Do not kill a helper against
personal calendars or blindly repeat a Save whose result is unknown.

1. In the test account only, install the supplied response-drop wrapper in a new
   private directory. Set `qa_helper` to the exact real helper and `qa_calendar_id`
   to **OMD QA A**, as in CAL-N05; record that helper's hash first. These commands
   only configure the wrapper and do not access Calendar:

   ```sh
   (
   set -eu
   qa_helper='/absolute/path/to/tested/omd-eventkit'
   qa_calendar_id='identifier-of-OMD-QA-A-in-the-test-account'
   qa_fault_dir='/tmp/omd-calendar-private-fault'
   mkdir -m 700 "$qa_fault_dir"
   cp scripts/calendar-native-drop-response.sh "$qa_fault_dir/omd-eventkit-qa"
   chmod u+x "$qa_fault_dir/omd-eventkit-qa"
   printf '%s\n' "$qa_helper" > "$qa_fault_dir/calendar-native-real-helper.txt"
   printf '%s\n' "$qa_calendar_id" > "$qa_fault_dir/calendar-native-target-id.txt"
   touch "$qa_fault_dir/calendar-native-drop-next-upsert"
   )
   ```

   Select that copied executable in **Advanced Calendar helper → Helper override**.
   Version/read commands pass through normally. While explicitly armed, an upsert
   accepts only a **new** event titled exactly `OMD QA unknown result` in the
   configured calendar with a request marker. It invokes the real helper once,
   retains the input/result under the private directory, then returns malformed
   output only if the real write succeeded. It never retries or grants access.
   All other armed creates/updates are rejected before invoking the real helper.
2. Save one new linked `OMD QA unknown result` event through that wrapper.
   Expect clear unknown-result/recovery guidance. The note/request marker must
   remain usable; no authoritative success or automatic second create is allowed.
3. Restore the exact real helper. Before retrying, check Calendar for that test
   event. **Sync** or **Retry full sync** must reconcile the existing event using
   its identity/request marker, with exactly one event and one note after two
   more Sync operations and a restart. Do not choose **Recreate…** while a copy
   still exists. A deliberate recreate requires its separate confirmation.
4. Keep the private response as proof of the actual commit, separately from the
   displayed error and reconciled event count. If the real write failed, this is
   a failed-write case, not a committed-response-loss PASS. The wrapper consumes
   its arm marker and refuses another armed attempt until its claim directory is
   deliberately cleared after reconciliation; do not clear it for an automatic
   retry. Uncommitted transport fixtures and stale updates (CAL-N07) are separate
   evidence; do not infer their results from this case.

## Cleanup and release handoff

Stop the loopback server with **Ctrl+C**. Delete only the disposable subscription,
QA calendars and test vault in the isolated account after preserving private
results. Restore any helper override and test-account permission changes. Restore
the original machine time zone only if changed during the managed dedicated-Mac
session; a separate test user did not isolate that setting. Never delete or edit
Calendar's SQLite files and never reset the main account's TCC permissions. Record the native matrix, exact build/helper identities,
tested account type/zone and any remaining **NOT RUN** rows with the release review.
