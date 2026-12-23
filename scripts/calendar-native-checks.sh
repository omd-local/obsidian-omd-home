#!/bin/sh
# Verify production date/identity helpers. Pass --unsaved-events to exercise native setters too.
set -eu

if [ "$(uname -s)" != Darwin ]; then
  echo 'Calendar native checks require macOS and the Swift Command Line Tools.' >&2
  exit 1
fi
for tool in python3 swiftc; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Calendar native checks require $tool; install the Command Line Tools outside Obsidian." >&2
    exit 1
  fi
done

repo_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
scratch_dir=$(mktemp -d "${TMPDIR:-/tmp}/omd-calendar-native.XXXXXX")
trap 'rm -rf "$scratch_dir"' EXIT HUP INT TERM
mkdir "$scratch_dir/module-cache"

# Keep every production implementation intact; only replace its CLI entry point.
# The test entry point neither requests Calendar access nor calls OmdEventKit.main.
python3 - "$repo_dir/eventkit-helper/Sources/omd-eventkit/main.swift" "$scratch_dir/production.swift" <<'PY'
from pathlib import Path
import sys

source = Path(sys.argv[1]).read_text()
entry = "@main\nstruct OmdEventKit"
if source.count(entry) != 1:
    raise SystemExit("Production EventKit entry point changed; review the native check runner before continuing.")
Path(sys.argv[2]).write_text(source.replace(entry, "struct OmdEventKit", 1))
PY

swiftc -parse-as-library -module-cache-path "$scratch_dir/module-cache" \
  "$scratch_dir/production.swift" "$repo_dir/scripts/calendar-native-checks.swift" \
  -o "$scratch_dir/calendar-native-checks"
"$scratch_dir/calendar-native-checks" "$@"
