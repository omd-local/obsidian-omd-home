#!/bin/sh
# Test-account-only wrapper: drop ONE explicitly armed synthetic create response.
# This never retries, creates calendars, requests permission, or changes settings.
set -eu
umask 077

qa_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
qa_config="$qa_dir/calendar-native-real-helper.txt"
if [ ! -f "$qa_config" ]; then
  echo 'QA wrapper needs an explicit real-helper path in calendar-native-real-helper.txt.' >&2
  exit 2
fi
IFS= read -r qa_real_helper < "$qa_config"
case "$qa_real_helper" in
  /*) ;;
  *) echo 'QA real-helper path must be absolute.' >&2; exit 2 ;;
esac
if [ ! -f "$qa_real_helper" ] || [ ! -x "$qa_real_helper" ] || [ "$qa_real_helper" -ef "$0" ]; then
  echo 'QA real-helper path must be a different executable regular file.' >&2
  exit 2
fi

qa_arm="$qa_dir/calendar-native-drop-next-upsert"
if [ "${1:-}" != upsert ] || [ ! -f "$qa_arm" ]; then
  exec "$qa_real_helper" "$@"
fi

# Deliberately refuse non-QA creates while armed, before invoking the real helper.
qa_results="$qa_dir/calendar-native-private-results"
mkdir -p "$qa_results"
qa_input=$(mktemp "$qa_results/request.XXXXXX")
cat > "$qa_input"
python3 - "$qa_input" "$qa_dir/calendar-native-target-id.txt" <<'PY'
import json
import sys
from pathlib import Path

try:
    event = json.loads(Path(sys.argv[1]).read_text())
    target = Path(sys.argv[2]).read_text().strip()
    if not (isinstance(event, dict)
            and target and event.get("appleCalendarId") == target
            and event.get("title") == "OMD QA unknown result"
            and not event.get("appleItemId")
            and event.get("clientRequestId")):
        raise ValueError("Not an allowed synthetic Calendar create")
except (OSError, ValueError, AssertionError, AttributeError, TypeError):
    raise SystemExit("Armed QA wrapper accepts only a new OMD QA unknown result event in the explicitly configured test calendar; nothing was sent.")
PY
if ! mkdir "$qa_dir/calendar-native-drop-response-claimed" 2>/dev/null; then
  echo 'QA response-drop was already claimed. Restore the real helper and reconcile before deliberately rearming.' >&2
  exit 2
fi
rm "$qa_arm"
qa_result=$(mktemp "$qa_results/response.XXXXXX")
if "$qa_real_helper" "$@" < "$qa_input" > "$qa_result"; then
  # The real command succeeded once. Retain its response privately and return
  # invalid output so the actual bridge must treat the write result as unknown.
  printf '%s\n' '{"ok":true,"event":'
else
  qa_status=$?
  cat "$qa_result"
  exit "$qa_status"
fi
