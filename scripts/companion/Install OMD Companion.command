#!/bin/bash
set -euo pipefail
umask 077

# This is a user-run external installer, never launched by the Obsidian plugin.
bundle="$(cd -P "$(/usr/bin/dirname "$0")" && pwd)"
destination="${HOME:?}/Library/Application Support/OMD Home/Companion"
mode="interactive"
verify_only=0
omd_override=""
brew_override=""
stage=""
backup=""
probe_file=""

fail() { printf '\nInstallation stopped: %s\n' "$*" >&2; exit 1; }
cleanup() {
  result=$?
  [ -z "$probe_file" ] || /bin/rm -f "$probe_file"
  [ -z "$stage" ] || /bin/rm -rf "$stage"
  if [ -n "$backup" ] && [ -d "$backup" ] && [ ! -e "$destination" ]; then
    /bin/mv "$backup" "$destination" || printf 'Previous installation remains at %s\n' "$backup" >&2
  fi
  if [ "$mode" = interactive ] && [ -t 0 ]; then
    printf '\nPress Return to close this installer. '
    read -r _ || true
  fi
  exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

while [ "$#" -gt 0 ]; do
  case "$1" in
    --calendar-only) mode="calendar" ;;
    --capture) mode="capture" ;;
    --verify-only) verify_only=1 ;;
    --destination|--omd-executable|--brew-executable)
      [ "$#" -ge 2 ] || fail "Missing value for $1."
      case "$1" in
        --destination) destination="$2" ;;
        --omd-executable) omd_override="$2" ;;
        --brew-executable) brew_override="$2" ;;
      esac
      shift ;;
    *) fail "Unknown option: $1" ;;
  esac
  shift
done

[ "$(/usr/bin/uname -s)" = Darwin ] || fail "This package supports macOS 14 or later."
os_major="$(/usr/bin/sw_vers -productVersion | /usr/bin/cut -d . -f 1)"
[[ "$os_major" =~ ^[0-9]+$ ]] && [ "$os_major" -ge 14 ] || fail "macOS 14 or later is required."
case "$(/usr/bin/uname -m)" in arm64|x86_64) ;; *) fail "This Mac architecture is not supported." ;; esac
case "$destination" in /*) ;; *) fail "The installation location must be absolute." ;; esac
case "$destination/" in /|//|*/../*|*/./*|*//*|*$'\n'*|*$'\r'*) fail "Unsafe installation location." ;; esac
[ "$destination" != "$HOME" ] && [ "$destination" != / ] || fail "Unsafe installation location."
case "$destination" in */Companion) ;; *) fail "Choose a dedicated Companion folder for installation." ;; esac

reject_symlinks() {
  local current="$1"
  while [ "$current" != / ]; do
    [ ! -L "$current" ] || fail "The installation location contains a symbolic link. Choose a regular local folder."
    if [ -e "$current" ] && [ ! -d "$current" ]; then fail "The installation location is not a folder."; fi
    current="$(/usr/bin/dirname "$current")"
  done
}

field() { /usr/bin/plutil -extract "$2" raw -o - "$1" 2>/dev/null; }
digest() { /usr/bin/shasum -a 256 "$1" | /usr/bin/cut -d ' ' -f 1; }
verify_bundle_checksums() {
  local line expected filename seen="|" count=0
  [ -f "$bundle/SHA256SUMS" ] && [ ! -L "$bundle/SHA256SUMS" ] || return 1
  [ "$(/usr/bin/stat -f %z "$bundle/SHA256SUMS")" -le 4096 ] || return 1
  while IFS= read -r line; do
    expected="${line%%  *}"
    filename="${line#*  }"
    [[ "$expected" =~ ^[0-9a-f]{64}$ ]] || return 1
    case "$filename" in omd-eventkit|companion.json|"Install OMD Companion.command"|LICENSE|README.md) ;; *) return 1 ;; esac
    case "$seen" in *"|$filename|"*) return 1 ;; esac
    seen="$seen$filename|"
    [ -f "$bundle/$filename" ] && [ ! -L "$bundle/$filename" ] || return 1
    [ "$(/usr/bin/stat -f %z "$bundle/$filename")" -le 104857600 ] || return 1
    [ "$(digest "$bundle/$filename")" = "$expected" ] || return 1
    count=$((count + 1))
  done < "$bundle/SHA256SUMS"
  [ "$count" -eq 5 ]
}
validate_manifest() {
  local directory="$1" expected actual
  [ -f "$directory/companion.json" ] && [ ! -L "$directory/companion.json" ] || return 1
  [ -f "$directory/omd-eventkit" ] && [ ! -L "$directory/omd-eventkit" ] && [ -x "$directory/omd-eventkit" ] || return 1
  [ "$(/usr/bin/stat -f %z "$directory/companion.json")" -le 16384 ] || return 1
  [ "$(field "$directory/companion.json" schema_version)" = 1 ] || return 1
  [[ "$(field "$directory/companion.json" companion_version)" =~ ^1\.[0-9]+\.[0-9]+$ ]] || return 1
  [ "$(field "$directory/companion.json" helper_protocol_version)" = 3 ] || return 1
  [ "$(field "$directory/companion.json" calendar_safety_contract)" = 1 ] || return 1
  [[ "$(field "$directory/companion.json" source_commit)" =~ ^[0-9a-f]{40}$ ]] || return 1
  [ "$(field "$directory/companion.json" minimum_macos_version)" = 14.0 ] || return 1
  [ "$(field "$directory/companion.json" architectures.0)" = arm64 ] || return 1
  [ "$(field "$directory/companion.json" architectures.1)" = x86_64 ] || return 1
  expected="$(field "$directory/companion.json" helper_sha256)"
  [[ "$expected" =~ ^[0-9a-f]{64}$ ]] || return 1
  actual="$(digest "$directory/omd-eventkit")"
  [ "$actual" = "$expected" ]
}

# Limit probes to ten seconds and a small, private output file. Only version
# metadata is requested here; installation never requests Calendar access.
run_probe() {
  local command="$1" pid timer result=0
  shift
  : > "$probe_file"
  (ulimit -f 1024; exec "$command" "$@") > "$probe_file" 2>/dev/null &
  pid=$!
  (/bin/sleep 10; kill -TERM "$pid" 2>/dev/null || true; /bin/sleep 1; kill -KILL "$pid" 2>/dev/null || true) </dev/null >/dev/null 2>&1 &
  timer=$!
  wait "$pid" || result=$?
  kill "$timer" 2>/dev/null || true
  wait "$timer" 2>/dev/null || true
  [ "$result" -eq 0 ] && [ "$(/usr/bin/stat -f %z "$probe_file")" -le 65536 ]
}

validate_capabilities() {
  local directory="$1"
  run_probe "$directory/omd-eventkit" version --capabilities || return 1
  [ "$(field "$probe_file" ok)" = true ] || return 1
  [ "$(field "$probe_file" version)" = 3 ] || return 1
  [ "$(field "$probe_file" calendarSafetyContract)" = 1 ] || return 1
  [ "$(field "$probe_file" scopedExistingUpdates)" = true ] || return 1
  [ "$(field "$probe_file" companionVersion)" = "$(field "$directory/companion.json" companion_version)" ]
}

reject_symlinks "$destination"
verify_bundle_checksums || fail "The package checksum is invalid. Download a fresh OMD Companion package."
validate_manifest "$bundle" || fail "The bundled Calendar component or checksum is invalid. Download a fresh OMD Companion package."
probe_file="$(/usr/bin/mktemp "${TMPDIR:-/tmp}/omd-companion-probe.XXXXXX")"
validate_capabilities "$bundle" || fail "The bundled Calendar component is incompatible. Download a fresh OMD Companion package."
if [ "$verify_only" -eq 1 ]; then
  printf 'OMD Companion verified. No components installed and no Calendar access requested.\n'
  exit 0
fi

if [ "$mode" = interactive ]; then
  printf '\nOMD Companion\n\n1. Calendar only (default) — offline, lightweight installation\n2. Capture + Calendar — reuse OMD or install it with existing Homebrew\n3. Cancel\n\nChoose 1, 2 or 3 [1]: '
  read -r choice || fail "No selection received; nothing installed."
  case "$choice" in ""|1) selected_mode="calendar" ;; 2) selected_mode="capture" ;; 3) printf 'Cancelled. Nothing installed.\n'; exit 0 ;; *) fail "Choose 1, 2 or 3 and try again." ;; esac
else
  selected_mode="$mode"
fi

omd_compatible() {
  local command="$1"
  [ -f "$command" ] && [ -x "$command" ] || return 1
  run_probe "$command" capabilities --json || return 1
  [ "$(field "$probe_file" protocol_version)" = 1 ] || return 1
  [ "$(field "$probe_file" enrich_note.supported)" = true ] || return 1
  [ "$(field "$probe_file" enrich_note.schema_versions.0)" = 1 ]
}

if [ "$selected_mode" = capture ]; then
  omd_found=0
  omd_candidates=("/Applications/OMD Engine.app/Contents/MacOS/omd" "$HOME/Applications/OMD Engine.app/Contents/MacOS/omd" /opt/homebrew/opt/omd/bin/omd /usr/local/opt/omd/bin/omd /opt/homebrew/bin/omd /usr/local/bin/omd "$HOME/.local/bin/omd")
  if [ -n "$omd_override" ]; then
    case "$omd_override" in /*) ;; *) fail "The explicit OMD executable must be absolute." ;; esac
    omd_candidates=("$omd_override")
  fi
  for command in "${omd_candidates[@]}"; do
    if [ -n "$command" ] && omd_compatible "$command"; then
      printf 'Existing compatible OMD found. Capture installation skipped.\n'
      omd_found=1
      break
    fi
  done
  if [ "$omd_found" -eq 0 ]; then
    brew=""
    brew_candidates=(/opt/homebrew/bin/brew /usr/local/bin/brew)
    if [ -n "$brew_override" ]; then
      case "$brew_override" in /*) ;; *) fail "The explicit Homebrew executable must be absolute." ;; esac
      brew_candidates=("$brew_override")
    fi
    for command in "${brew_candidates[@]}"; do
      if [ -n "$command" ] && [ -f "$command" ] && [ -x "$command" ]; then brew="$command"; break; fi
    done
    [ -n "$brew" ] || fail "Capture needs Homebrew first. Install it from https://brew.sh, then run this installer again and choose Capture + Calendar. You can choose Calendar only now without Homebrew. No existing Calendar component was changed."
    printf 'Installing Capture with Homebrew. This downloads OMD and document, video and OCR dependencies; no AI models are installed.\n'
    "$brew" install omd-local/omd/omd || fail "Capture installation did not finish. Review Homebrew’s message, then run this installer again. No existing Calendar component was changed."
    omd_found=0
    for command in "$(/usr/bin/dirname "$brew")/omd" /opt/homebrew/opt/omd/bin/omd /usr/local/opt/omd/bin/omd; do
      if omd_compatible "$command"; then omd_found=1; break; fi
    done
    [ "$omd_found" -eq 1 ] || fail "OMD was installed but its connection check failed. Return to OMD Home and choose Check OMD connection. No existing Calendar component was changed."
  fi
fi

if [ -d "$destination" ] && validate_manifest "$destination" && validate_capabilities "$destination"; then
  printf '\nCompatible Calendar component already installed. Installation skipped.\n'
else
  [ ! -d "$destination" ] || [ -f "$destination/companion.json" ] || fail "This Companion folder contains an unrecognized installation. It was left unchanged."
  parent="$(/usr/bin/dirname "$destination")"
  /bin/mkdir -p "$parent"
  reject_symlinks "$destination"
  stage="$(/usr/bin/mktemp -d "$parent/.companion-install.XXXXXX")"
  /usr/bin/install -m 755 "$bundle/omd-eventkit" "$stage/omd-eventkit"
  /usr/bin/install -m 644 "$bundle/companion.json" "$stage/companion.json"
  /usr/bin/install -m 644 "$bundle/LICENSE" "$stage/LICENSE"
  validate_manifest "$stage" && validate_capabilities "$stage" || fail "The staged component could not be verified. The previous installation was kept."
  if [ -d "$destination" ]; then
    backup="$(/usr/bin/mktemp -d "$parent/.companion-previous.XXXXXX")"
    /bin/rmdir "$backup"
    /bin/mv "$destination" "$backup"
  fi
  /bin/mv "$stage" "$destination"
  stage=""
  if [ -n "$backup" ]; then
    printf 'Previous component retained at %s\n' "$backup"
    backup=""
  fi
fi

printf '\nCalendar component ready. Return to Settings → OMD Home → Calendar. If the component still appears missing, choose Check setup. When it is ready, choose Connect Apple Calendar. Allow access when macOS asks, then select your calendars.\n'
if [ "$selected_mode" = calendar ]; then printf 'Capture was not installed. You can add it later by running this installer and choosing Capture + Calendar.\n'; fi
printf 'Your vault notes, calendar selection and pending sync results were not changed.\n'
