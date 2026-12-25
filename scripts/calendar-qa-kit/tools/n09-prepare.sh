#!/bin/sh
# Preparation only: calendars is a read; no upsert is executed here.
set -eu
umask 077
: "${OMD_CALENDAR_HELPER:?Set the verified helper absolute path first}"
: "${OMD_QA_WORK:?Set the private QA work directory first}"
: "${OMD_QA_PYTHON:?Set the working Python 3 interpreter first}"
: "${OMD_QA_KIT:?Use Start Calendar QA.command}"
case "$OMD_CALENDAR_HELPER" in /*) ;; *) echo 'Stop: absolute helper path required' >&2; exit 1 ;; esac
[ -f "$OMD_CALENDAR_HELPER" ] && [ -x "$OMD_CALENDAR_HELPER" ]
qa_active_file=${OMD_QA_ACTIVE_N09:-}
case "$qa_active_file" in ''|/*) ;; *) echo 'Stop: absolute active-session path required' >&2; exit 1 ;; esac
[ ! -L "$OMD_QA_WORK" ] && [ ! -L "$qa_active_file" ]
qa_python=$("$OMD_QA_PYTHON" - <<'PY'
import os, sys
from pathlib import Path
runtime = Path(sys.executable).resolve(strict=True)
if sys.version_info < (3, 7) or not runtime.is_absolute() or not runtime.is_file() or not os.access(runtime, os.X_OK):
    raise SystemExit("Stop: a working, separately available Python 3.7+ runtime is required")
print(runtime)
PY
)
qa_fault_dir="$OMD_QA_WORK/fault"
[ ! -e "$qa_fault_dir" ] && [ ! -L "$qa_fault_dir" ] || {
    echo 'Stop: existing N09 evidence is retained. Restore the real helper; use a fresh QA attempt instead of rearming this one.' >&2
    exit 1
}
qa_preflight=$(mktemp "$OMD_QA_WORK/.n09-calendars.XXXXXX")
trap 'rm -f "$qa_preflight"' 0
trap 'exit 1' HUP INT TERM
if ! "$OMD_CALENDAR_HELPER" calendars > "$qa_preflight"; then
    echo 'Stop: Calendar access could not be checked. Restore access, restart the requesting app if required, then run preparation again.' >&2
    exit 1
fi
qa_calendar_id=$("$qa_python" - "$qa_preflight" <<'PY'
import json, sys
from pathlib import Path
try:
    response = json.loads(Path(sys.argv[1]).read_text())
except (ValueError, OSError):
    raise SystemExit("Stop: the Calendar helper returned invalid data; restore the real helper and check its connection")
if (not isinstance(response, dict) or not isinstance(response.get("calendars"), list)
        or any(not isinstance(item, dict) for item in response["calendars"])):
    raise SystemExit("Stop: the Calendar helper returned an invalid calendar list")
calendars = [c for c in response.get("calendars", []) if c.get("title") == "OMD QA A"]
if response.get("ok") is not True or len(calendars) != 1:
    raise SystemExit("Stop: expected exactly one OMD QA A calendar")
calendar = calendars[0]
if (calendar.get("allowsModifications") is not True
        or not isinstance(calendar.get("id"), str) or not calendar["id"].strip()):
    raise SystemExit("Stop: OMD QA A must be writable and have an ID")
print(calendar["id"])
PY
)
mkdir -m 700 "$qa_fault_dir"
mv "$qa_preflight" "$qa_fault_dir/calendars.json"
mkdir "$qa_fault_dir/python-bin"
ln -s "$qa_python" "$qa_fault_dir/python-bin/python3"
cp "$OMD_QA_KIT/tools/calendar-native-drop-response.sh" "$qa_fault_dir/omd-eventkit-qa-transport"
chmod 700 "$qa_fault_dir/omd-eventkit-qa-transport"
cat > "$qa_fault_dir/omd-eventkit-qa" <<'SH'
#!/bin/sh
set -eu
qa_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
[ -x "$qa_dir/python-bin/python3" ] || { echo 'QA Python unavailable. Restore the real helper.' >&2; exit 2; }
PATH="$qa_dir/python-bin:/usr/bin:/bin:/usr/sbin:/sbin"
export PATH
case "${1:-}" in
  version|calendars|events|lookup) ;;
  upsert)
    qa_active_config="$qa_dir/calendar-native-active-session.txt"
    [ -f "$qa_active_config" ] && [ ! -L "$qa_active_config" ] || {
      echo 'QA session metadata missing. Restore the real helper; no write was sent.' >&2; exit 2;
    }
    IFS= read -r qa_active_file < "$qa_active_config"
    case "$qa_active_file" in
      legacy) ;;
      /*)
      [ -f "$qa_active_file" ] && [ ! -L "$qa_active_file" ] || {
        echo 'QA session is not active. Restore the real helper; no write was sent.' >&2; exit 2;
      }
      IFS= read -r qa_active_dir < "$qa_active_file"
      [ "$qa_active_dir" = "$qa_dir" ] || {
        echo 'Old QA wrapper is inactive. Use the current session or restore the real helper; no write was sent.' >&2; exit 2;
      } ;;
      *) echo 'QA session metadata invalid. Restore the real helper; no write was sent.' >&2; exit 2 ;;
    esac
    [ -f "$qa_dir/calendar-native-drop-next-upsert" ] && [ ! -d "$qa_dir/calendar-native-drop-response-claimed" ] || {
      echo 'QA wrapper was already used. Restore the real helper and reconcile; no second write was sent.' >&2; exit 2;
    } ;;
  *) echo 'QA wrapper allows read commands and one armed create only. Restore the real helper; no write was sent.' >&2; exit 2 ;;
esac
exec "$qa_dir/omd-eventkit-qa-transport" "$@"
SH
chmod 700 "$qa_fault_dir/omd-eventkit-qa"
printf '%s\n' "$OMD_CALENDAR_HELPER" > "$qa_fault_dir/calendar-native-real-helper.txt"
printf '%s\n' "$qa_calendar_id" > "$qa_fault_dir/calendar-native-target-id.txt"
printf '%s\n' "${qa_active_file:-legacy}" > "$qa_fault_dir/calendar-native-active-session.txt"
shasum -a 256 "$OMD_CALENDAR_HELPER" "$OMD_QA_KIT/tools/calendar-native-drop-response.sh" > "$qa_fault_dir/preparation-hashes.txt"
touch "$qa_fault_dir/calendar-native-drop-next-upsert"
printf 'QA helper override: %s/omd-eventkit-qa\n' "$qa_fault_dir"
printf 'Restore real helper override immediately after ONE Save: %s\n' "$OMD_CALENDAR_HELPER"
printf 'Private evidence: %s\n' "$qa_fault_dir"
printf '%s\n' 'Do not Save twice. Restore the real helper, inspect Calendar, then Sync to reconcile. Never upload these private results.'
