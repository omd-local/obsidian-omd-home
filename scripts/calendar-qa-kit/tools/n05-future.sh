#!/bin/sh
# Run manually only in the isolated test account, after initial denial/grant.
set -eu
umask 077
: "${OMD_CALENDAR_HELPER:?Set the verified helper absolute path first}"
: "${OMD_QA_WORK:?Set the private QA work directory first}"
: "${OMD_QA_PYTHON:?Set the working Python 3 interpreter first}"
qa_records="$OMD_QA_WORK/evidence/n05"
[ ! -L "$OMD_QA_WORK" ] && [ ! -L "$OMD_QA_WORK/evidence" ] && [ ! -L "$qa_records" ] || {
  echo 'Stop: private N05 evidence directories must not be a symlink.' >&2
  exit 1
}
if ! mkdir -m 700 "$qa_records"; then
  echo 'Stop: existing N05 evidence is retained, or its directory cannot be created. The previous result is not established by this invocation; do not rerun a write.' >&2
  exit 1
fi

qa_phase=preflight
finish() {
  qa_status=$?
  trap - 0
  [ "$qa_status" -ne 0 ] || return 0
  if [ "$qa_phase" = preflight ]; then
    printf '%s\n' 'blocked-before-write' > "$qa_records/outcome.txt" || :
    echo 'N05 stopped before write; no upsert was sent in this invocation. Keep the private evidence; do not overwrite this attempt.' >&2
    # Reserved for the launcher: this invocation failed before the write boundary.
    exit 78
  fi
  printf '%s\n' 'write-result-unconfirmed' > "$qa_records/outcome.txt" || :
  echo 'N05 stopped after the write boundary. A write may already have committed. Preserve results and Calendar; do not retry.' >&2
  exit 1
}
trap finish 0
trap 'exit 1' HUP INT TERM

capture_helper() {
  qa_step=$1
  shift
  if "$OMD_CALENDAR_HELPER" "$@" > "$qa_records/$qa_step.json" 2> "$qa_records/$qa_step.stderr"; then
    printf '0\n' > "$qa_records/$qa_step.exit-status"
  else
    qa_helper_status=$?
    printf '%s\n' "$qa_helper_status" > "$qa_records/$qa_step.exit-status"
    printf 'N05 helper step %s failed; its stderr and exit status are retained privately.\n' "$qa_step" >&2
    case "$qa_step" in
      calendars|events-before)
        echo 'Check Calendar access for this Terminal session; Obsidian may have separate permission. Restore access and restart the requesting app if required before a new reviewed attempt.' >&2 ;;
    esac
    return "$qa_helper_status"
  fi
}

capture_helper calendars calendars
qa_calendar_id=$("$OMD_QA_PYTHON" - "$qa_records/calendars.json" <<'PY'
import json, sys
from pathlib import Path
response = json.loads(Path(sys.argv[1]).read_text())
calendars = [c for c in response.get("calendars", []) if c.get("title") == "OMD QA A"]
if response.get("ok") is not True or len(calendars) != 1:
    raise SystemExit("Stop: expected exactly one OMD QA A calendar")
calendar = calendars[0]
if not calendar.get("allowsModifications") or not calendar.get("id"):
    raise SystemExit("Stop: OMD QA A must be writable and have an ID")
print(calendar["id"])
PY
)
capture_helper events-before events --start 2027-01-01T00:00:00Z \
  --end 2027-03-01T00:00:00Z --calendars "$qa_calendar_id"
"$OMD_QA_PYTHON" - "$qa_records" "$qa_calendar_id" <<'PY'
import json, sys
from pathlib import Path
from datetime import datetime, timedelta, timezone
root = Path(sys.argv[1])
response = json.loads((root / "events-before.json").read_text())
series = sorted([e for e in response.get("events", [])
                 if e.get("title") == "OMD QA recurrence future"], key=lambda e: e["start"])
expected = [datetime(2027, 1, 5, 23, tzinfo=timezone.utc) + timedelta(weeks=i) for i in range(6)]
actual = [datetime.fromisoformat(e["start"].replace("Z", "+00:00")) for e in series]
if response.get("ok") is not True or actual != expected:
    raise SystemExit("Stop: future series must contain exactly six unchanged weekly occurrences")
event = dict(series[2])
if event.get("appleCalendarId") != sys.argv[2] or not all(event.get(k) for k in
        ["appleItemId", "occurrenceDate", "externalModifiedAt"]):
    raise SystemExit("Stop: occurrence identity, target calendar or current version is missing")
event["title"] = "OMD QA future 3 onward"
(root / "future.json").write_text(json.dumps(event))
PY
# Cross the conservative boundary BEFORE reserving the marker or invoking upsert.
# Failures from here onward cannot be treated as evidence that no write occurred.
qa_phase=write-attempted
(set -C; printf '%s\n' 'One future upsert may have been invoked; never replay this attempt.' > "$qa_records/write-attempted")
capture_helper future-result upsert --span future --start-hint 2027-01-19T23:00:00Z \
  < "$qa_records/future.json"
capture_helper events-after events --start 2027-01-01T00:00:00Z \
  --end 2027-03-01T00:00:00Z --calendars "$qa_calendar_id"
"$OMD_QA_PYTHON" - "$qa_records" <<'PY'
import json, sys
from pathlib import Path
from datetime import datetime, timedelta, timezone
root = Path(sys.argv[1])
result = json.loads((root / "future-result.json").read_text())
response = json.loads((root / "events-after.json").read_text())
names = ["OMD QA recurrence future", "OMD QA future 3 onward"]
series = sorted([e for e in response.get("events", []) if e.get("title") in names], key=lambda e: e["start"])
expected = [datetime(2027, 1, 5, 23, tzinfo=timezone.utc) + timedelta(weeks=i) for i in range(6)]
actual = [datetime.fromisoformat(e["start"].replace("Z", "+00:00")) for e in series]
if result.get("ok") is not True or response.get("ok") is not True or actual != expected:
    raise SystemExit("Stop: write response, event count or occurrence times require inspection; do not retry Save")
if [e["title"] for e in series] != [names[0]] * 2 + [names[1]] * 4:
    raise SystemExit("Stop: future titles differ from expected; preserve results and do not retry")
print("Protocol result: six occurrences; first two unchanged; last four renamed. Check Calendar and OMD too.")
PY
printf '%s\n' 'verified-helper-result' > "$qa_records/outcome.txt"
