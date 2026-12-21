#!/bin/sh
# Run manually only in the isolated test account, after initial denial/grant.
set -eu
: "${OMD_CALENDAR_HELPER:?Set the verified helper absolute path first}"
: "${OMD_QA_WORK:?Set the private QA work directory first}"
: "${OMD_QA_PYTHON:?Set the working Python 3 interpreter first}"
qa_records="$OMD_QA_WORK/evidence/n05"
mkdir -m 700 "$qa_records"
"$OMD_CALENDAR_HELPER" calendars > "$qa_records/calendars.json"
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
"$OMD_CALENDAR_HELPER" events --start 2027-01-01T00:00:00Z \
  --end 2027-03-01T00:00:00Z --calendars "$qa_calendar_id" \
  > "$qa_records/events-before.json"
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
"$OMD_CALENDAR_HELPER" upsert --span future --start-hint 2027-01-19T23:00:00Z \
  < "$qa_records/future.json" > "$qa_records/future-result.json"
"$OMD_CALENDAR_HELPER" events --start 2027-01-01T00:00:00Z \
  --end 2027-03-01T00:00:00Z --calendars "$qa_calendar_id" \
  > "$qa_records/events-after.json"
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
