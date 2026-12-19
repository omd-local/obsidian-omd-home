#!/bin/sh
# Write synthetic iCalendar files. This script never imports or reads calendars.
set -eu
if [ "$#" -ne 1 ]; then
  echo 'Usage: sh scripts/calendar-native-fixtures.sh <new-output-directory>' >&2
  exit 1
fi
python3 - "$1" <<'PY'
from pathlib import Path
import sys

destination = Path(sys.argv[1])
destination.mkdir(parents=True, exist_ok=False)

def event(uid, title, start, end, rule=None):
    lines = ["BEGIN:VEVENT", f"UID:{uid}@omd-home.invalid", "DTSTAMP:20261214T000000Z",
             f"SUMMARY:{title}", f"DTSTART{start}", f"DTEND{end}"]
    if rule:
        lines.append(f"RRULE:{rule}")
    return lines + ["END:VEVENT"]

def write(name, events):
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//OMD Home//Synthetic Calendar QA//EN",
             "CALSCALE:GREGORIAN"]
    for item in events:
        lines.extend(item)
    lines.append("END:VCALENDAR")
    path = destination / name
    path.write_bytes(("\r\n".join(lines) + "\r\n").encode())
    print(path)

write("boundaries.ics", [
    event("la-spring-timed", "OMD QA LA spring timed", ":20270314T093000Z", ":20270314T103000Z"),
    event("la-fall-timed", "OMD QA LA fall repeated hour", ":20271107T083000Z", ":20271107T093000Z"),
    event("la-spring-day", "OMD QA LA spring all-day", ";VALUE=DATE:20270314", ";VALUE=DATE:20270315"),
    event("la-fall-day", "OMD QA LA fall all-day", ";VALUE=DATE:20271107", ";VALUE=DATE:20271108"),
    event("nz-fall-day", "OMD QA NZ fall all-day", ";VALUE=DATE:20270404", ";VALUE=DATE:20270405"),
    event("nz-spring-day", "OMD QA NZ spring all-day", ";VALUE=DATE:20270926", ";VALUE=DATE:20270927"),
])
write("recurrence.ics", [
    event("recurring-this", "OMD QA recurrence this", ":20270105T210000Z", ":20270105T220000Z", "FREQ=WEEKLY;COUNT=6"),
    event("recurring-future", "OMD QA recurrence future", ":20270105T230000Z", ":20270106T000000Z", "FREQ=WEEKLY;COUNT=6"),
])
write("read-only.ics", [
    event("readonly", "OMD QA subscribed read-only", ":20270106T010000Z", ":20270106T020000Z"),
])
write("scope-b.ics", [
    event("scope-b", "OMD QA unselected calendar B", ":20270106T030000Z", ":20270106T040000Z"),
])
PY
