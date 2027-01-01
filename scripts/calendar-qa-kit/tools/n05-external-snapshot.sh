#!/bin/sh
# Read-only source evidence for the external Calendar future-series test.
set -eu
umask 077
: "${OMD_CALENDAR_HELPER:?Set the verified helper absolute path first}"
: "${OMD_QA_WORK:?Set the private QA work directory first}"
: "${OMD_QA_PYTHON:?Set the working Python 3 interpreter first}"
[ "$#" -eq 1 ] || { echo 'Usage: n05-external-snapshot.sh before-edit|after-edit|after-sync' >&2; exit 1; }
qa_stage=$1
case "$qa_stage" in before-edit|after-edit|after-sync) ;; *) echo 'Stop: unknown N05-B snapshot stage' >&2; exit 1 ;; esac
case "$OMD_CALENDAR_HELPER" in /*) ;; *) echo 'Stop: absolute helper path required' >&2; exit 1 ;; esac
case "$OMD_QA_WORK" in /*) ;; *) echo 'Stop: absolute private QA work directory required' >&2; exit 1 ;; esac
case "$OMD_QA_PYTHON" in /*) ;; *) echo 'Stop: absolute Python interpreter path required' >&2; exit 1 ;; esac
[ -f "$OMD_CALENDAR_HELPER" ] && [ -x "$OMD_CALENDAR_HELPER" ]
[ -d "$OMD_QA_WORK" ]
qa_base="$OMD_QA_WORK/evidence/n05-external"
[ ! -L "$OMD_QA_WORK" ] && [ ! -L "$OMD_QA_WORK/evidence" ] && [ ! -L "$qa_base" ] || {
  echo 'Stop: private evidence directories must not be a symlink.' >&2
  exit 1
}
qa_require_private_storage() {
  "$OMD_QA_PYTHON" - "$OMD_QA_WORK" "$@" <<'PY'
import os, stat, sys, tempfile
from pathlib import Path
if sys.version_info < (3, 7):
    raise SystemExit("Stop: an already available Python 3.7+ runtime is required")
root = Path(sys.argv[1])
probe = None
try:
    directories = [root, root / "evidence", root / "evidence/n05-external"]
    for path in directories + [Path(value) for value in sys.argv[2:]]:
        if path in directories and not os.path.lexists(path):
            continue
        info = path.lstat()
        expected = 0o700 if stat.S_ISDIR(info.st_mode) else 0o600
        if (stat.S_ISLNK(info.st_mode)
                or not (stat.S_ISDIR(info.st_mode) or stat.S_ISREG(info.st_mode))
                or stat.S_IMODE(info.st_mode) != expected):
            raise ValueError("private directory/file permissions are not enforced")
    descriptor, probe = tempfile.mkstemp(prefix=".omd-private-permission-probe-", dir=str(root))
    try:
        os.fchmod(descriptor, 0o600)
        if stat.S_IMODE(os.fstat(descriptor).st_mode) != 0o600:
            raise ValueError("private file permissions are not enforced")
    finally:
        os.close(descriptor)
except (OSError, ValueError):
    raise SystemExit("Stop: private evidence permissions require enforced 0700 directories and 0600 files. This storage is unsupported; no further Calendar query will run.")
finally:
    if probe is not None:
        os.unlink(probe)
PY
}
# Check harmless storage before even listing Calendar names. umask alone does
# not guarantee private evidence on filesystems such as ExFAT.
qa_require_private_storage
qa_expected_id=$("$OMD_QA_PYTHON" - "$qa_base" "$qa_stage" <<'PY'
import json, sys
from pathlib import Path
if sys.version_info < (3, 7):
    raise SystemExit("Stop: an already available Python 3.7+ runtime is required")
root, stage = Path(sys.argv[1]), sys.argv[2]
if stage == "before-edit":
    print("")
else:
    required = ["before-edit"] + (["after-edit"] if stage == "after-sync" else [])
    summaries = []
    for previous in required:
        path = root / previous / "summary.json"
        if not path.is_file():
            raise SystemExit("Stop: run the earlier N05-B snapshot stages first")
        summary = json.loads(path.read_text())
        if summary.get("stage") != previous or summary.get("matches_expected") is not True:
            raise SystemExit(f"Stop: the {previous} snapshot failed. Preserve evidence and do not edit or reimport")
        summaries.append(summary)
    identity = summaries[0].get("calendar_id")
    if not identity or any(item.get("calendar_id") != identity for item in summaries):
        raise SystemExit("Stop: prior N05-B calendar identity is inconsistent")
    print(identity)
PY
)
mkdir -p "$qa_base"
qa_records="$qa_base/$qa_stage"
if ! mkdir -m 700 "$qa_records"; then
  echo 'Stop: this N05-B stage already exists or cannot be created. Preserve its evidence; do not overwrite it.' >&2
  exit 1
fi
qa_require_private_storage "$qa_records"
if ! "$OMD_CALENDAR_HELPER" calendars > "$qa_records/calendars.json"; then
  printf 'Stop: calendar listing failed. Preserve private evidence: %s\n' "$qa_records" >&2
  exit 1
fi
qa_require_private_storage "$qa_records/calendars.json"
qa_calendar_id=$("$OMD_QA_PYTHON" - "$qa_records/calendars.json" "$qa_expected_id" <<'PY'
import json, sys
from pathlib import Path
response = json.loads(Path(sys.argv[1]).read_text())
calendars = [item for item in response.get("calendars", [])
             if item.get("title") == "OMD QA Future External"]
if response.get("ok") is not True or len(calendars) != 1:
    raise SystemExit("Stop: expected exactly one OMD QA Future External calendar")
calendar = calendars[0]
identity = calendar.get("id")
if calendar.get("allowsModifications") is not True or not isinstance(identity, str) or not identity.strip():
    raise SystemExit("Stop: OMD QA Future External must be writable and have an ID")
if sys.argv[2] and identity != sys.argv[2]:
    raise SystemExit("Stop: N05-B calendar identity changed; preserve evidence and do not reimport")
print(identity)
PY
)
if ! "$OMD_CALENDAR_HELPER" events --start 2027-01-01T00:00:00Z \
  --end 2027-03-01T00:00:00Z --calendars "$qa_calendar_id" \
  > "$qa_records/events.json"; then
  printf 'Stop: source event query failed. Preserve private evidence: %s\n' "$qa_records" >&2
  exit 1
fi
qa_require_private_storage "$qa_records/events.json"
"$OMD_QA_PYTHON" - "$qa_records" "$qa_calendar_id" "$qa_stage" <<'PY'
import json, sys
from pathlib import Path
from datetime import datetime, timedelta, timezone
root, identity, stage = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
response = json.loads((root / "events.json").read_text())
events = response.get("events")
if response.get("ok") is not True or not isinstance(events, list) or any(not isinstance(item, dict) for item in events):
    raise SystemExit("Stop: source response is invalid. Preserve the raw snapshot; do not reimport or repair events")
def instant(value):
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return parsed.astimezone(timezone.utc) if parsed.tzinfo else None
    except (AttributeError, TypeError, ValueError):
        return None
def iso(value):
    return value.isoformat().replace("+00:00", "Z") if value is not None else None
expected = [datetime(2027, 1, 5, 23, tzinfo=timezone.utc) + timedelta(weeks=index) for index in range(6)]
ordered = sorted(events, key=lambda item: item.get("start") if isinstance(item.get("start"), str) else "")
actual = [instant(item.get("start")) for item in ordered]
expected_titles = ["OMD QA recurrence external"] * 6 if stage == "before-edit" else ["OMD QA recurrence external"] * 2 + ["OMD QA external 3 onward"] * 4
matches = (actual == expected
           and [item.get("title") for item in ordered] == expected_titles
           and all(item.get("appleCalendarId") == identity for item in ordered)
           and all(instant(item.get("end")) == start + timedelta(hours=1) for item, start in zip(ordered, expected)))
fields = ["id", "title", "start", "end", "appleCalendarId", "appleItemId", "appleExternalId", "occurrenceDate", "externalModifiedAt"]
summary = {
    "schema_version": 1, "stage": stage, "calendar_id": identity,
    "read_only_source_snapshot": True, "matches_expected": matches,
    "event_count": len(events), "expected_count": 6,
    "missing_starts": [iso(start) for start in expected if start not in actual],
    "unexpected_starts": [iso(start) for start in actual if start not in expected],
    "expected_titles": expected_titles,
    "events": [{field: item.get(field) for field in fields} for item in ordered],
}
(root / "summary.json").write_text(json.dumps(summary, indent=2) + "\n")
print("Private N05-B source evidence: " + str(root))
if not matches:
    raise SystemExit("Stop: source snapshot differs from the expected six occurrences. Preserve evidence; do not reimport, repeat the edit or repair events. This does not identify the cause.")
print("Snapshot matches this stage's six expected occurrences. Complete Calendar and OMD visual checks separately; this is not an overall N05 PASS.")
PY
