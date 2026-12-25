#!/bin/sh
# Manual QA only. Verify files before using the helper or any bundled test script.
set -eu
umask 077
qa_kit=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
qa_bundle=$(CDPATH= cd -- "$qa_kit/.." && pwd)
PATH=/usr/bin:/bin:/usr/sbin:/sbin
export PATH

finish() {
  qa_status=$?
  if [ "$qa_status" -ne 0 ]; then
    printf '\nStopped. Preserve any private results; do not automatically retry a write.\n' >&2
  fi
  if [ -t 0 ] && [ "${1:-}" != no_pause ]; then
    printf '\nPress Return to close this window. '
    IFS= read -r qa_close || :
  fi
}
trap finish 0

cd "$qa_bundle"
/usr/bin/shasum -a 256 -c SHA256SUMS
printf '\nPackage identity — compare source_commit with the matching plugin candidate:\n'
cat build-info.json
OMD_CALENDAR_HELPER="$qa_bundle/omd-eventkit"
OMD_QA_KIT="$qa_kit"
export OMD_CALENDAR_HELPER OMD_QA_KIT
[ -f "$OMD_CALENDAR_HELPER" ] && [ ! -L "$OMD_CALENDAR_HELPER" ] && [ -x "$OMD_CALENDAR_HELPER" ]
qa_version=$("$OMD_CALENDAR_HELPER" version)
case "$(printf '%s' "$qa_version" | tr -d '[:space:]')" in
  '{"ok":true,"version":3}'|'{"version":3,"ok":true}') ;;
  *) echo 'Stop: helper protocol must be 3.' >&2; exit 1 ;;
esac
printf '\nVerified helper version: %s\n' "$qa_version"
printf 'Real helper / 恢复时填写的真实 helper: %s\n' "$OMD_CALENDAR_HELPER"
if [ "$#" -eq 1 ] && [ "$1" = --verify-only ]; then
  trap - 0
  exit 0
fi
qa_requested_case=''
if [ "$#" -eq 2 ] && [ "$1" = --prepare-n09 ]; then
  case "$2" in N09A|N09B) qa_requested_case=$2 ;; *) echo 'Choose N09A or N09B.' >&2; exit 1 ;; esac
elif [ "$#" -ne 0 ]; then
  echo 'Usage: Start Calendar QA.command [--verify-only | --prepare-n09 N09A|N09B]' >&2
  exit 1
fi

require_python() {
  qa_python_candidate=''
  for qa_candidate in "${OMD_QA_PYTHON:-}" /opt/homebrew/bin/python3 /usr/local/bin/python3; do
    [ -n "$qa_candidate" ] || continue
    case "$qa_candidate" in /usr/bin/*|/Library/Developer/*) continue ;; /*) ;; *) continue ;; esac
    if [ -f "$qa_candidate" ] && [ -x "$qa_candidate" ]; then qa_python_candidate="$qa_candidate"; break; fi
  done
  if [ -z "$qa_python_candidate" ]; then
    printf '\nN05/N09/N08 server need an existing Python 3.7+ runtime, not Xcode.\n'
    printf 'Enter its absolute executable path, or Return to skip this case: '
    IFS= read -r qa_python_candidate
    [ -n "$qa_python_candidate" ] || return 1
  fi
  case "$qa_python_candidate" in
    /usr/bin/*|/Library/Developer/*) echo 'Developer-tool Python stubs are not used. Case NOT RUN.' >&2; return 1 ;;
    /*) ;;
    *) echo 'Absolute executable path required. Case NOT RUN.' >&2; return 1 ;;
  esac
  [ -f "$qa_python_candidate" ] && [ -x "$qa_python_candidate" ] || {
    echo 'Python executable not found. Case NOT RUN.' >&2; return 1;
  }
  OMD_QA_PYTHON=$("$qa_python_candidate" -c 'import os,sys; from pathlib import Path
p=Path(sys.executable).resolve(strict=True)
if sys.version_info < (3,7) or not p.is_absolute() or not os.access(p,os.X_OK):
    raise SystemExit("Existing Python 3.7+ required; case NOT RUN")
print(p)') || { echo 'Python unavailable. Case NOT RUN; no Calendar access occurred.' >&2; return 1; }
  case "$OMD_QA_PYTHON" in /usr/bin/*|/Library/Developer/*) echo 'Developer-tool Python is not used. Case NOT RUN.' >&2; return 1 ;; esac
  export OMD_QA_PYTHON
}

require_test_account() {
  qa_test_calendar=${1:-OMD QA A}
  printf '\nUse only the isolated macOS test account and disposable %s calendar.\n' "$qa_test_calendar"
  printf 'First-denial testing in Obsidian must already be recorded; this action may read Calendar.\n'
  printf 'Type %s to confirm that setup (anything else cancels): ' "$qa_test_calendar"
  IFS= read -r qa_confirm
  [ "$qa_confirm" = "$qa_test_calendar" ] || { echo 'Cancelled; Calendar was not accessed.'; return 1; }
}

private_work() {
  qa_hash=$(/usr/bin/shasum -a 256 "$OMD_CALENDAR_HELPER")
  qa_hash=${qa_hash%% *}
  qa_base="$HOME/Library/Application Support/OMD Home Calendar QA"
  OMD_QA_WORK="$qa_base/$qa_hash"
  export OMD_QA_WORK
  [ ! -L "$qa_base" ] && [ ! -L "$OMD_QA_WORK" ] && [ ! -L "$OMD_QA_WORK/evidence" ] || {
    echo 'Stop: private evidence path must not be a symlink.' >&2; return 1;
  }
  mkdir -p "$qa_base" "$OMD_QA_WORK/evidence"
  chmod 700 "$qa_base" "$OMD_QA_WORK" "$OMD_QA_WORK/evidence"
  printf 'Private results (keep off GitHub): %s\n' "$OMD_QA_WORK"
}

prepare_n09() {
  qa_case=$1
  printf '\n%s prepares a new private wrapper; no event is created now.\n' "$qa_case"
  printf 'Restore the real helper and reconcile the previous result BEFORE starting another session.\n'
  require_test_account || return 1
  require_python || return 1
  qa_base="$HOME/Library/Application Support/OMD Home Calendar QA"
  [ ! -L "$qa_base" ] || { echo 'Stop: private QA directory must not be a symlink.' >&2; return 1; }
  mkdir -p "$qa_base" || return 1
  chmod 700 "$qa_base" || return 1
  OMD_QA_ACTIVE_N09="$qa_base/current-n09-session.txt"
  [ ! -L "$OMD_QA_ACTIVE_N09" ] || { echo 'Stop: active-session file must not be a symlink.' >&2; return 1; }
  [ ! -e "$OMD_QA_ACTIVE_N09" ] || [ -f "$OMD_QA_ACTIVE_N09" ] || {
    echo 'Stop: active-session path must be a regular file.' >&2; return 1;
  }
  OMD_QA_WORK=$(mktemp -d "$qa_base/$qa_case.XXXXXX") || return 1
  export OMD_QA_WORK OMD_QA_ACTIVE_N09
  /bin/sh "$qa_kit/tools/n09-prepare.sh" || return 1
  qa_wrapper="$OMD_QA_WORK/fault/omd-eventkit-qa"
  qa_steps="$OMD_QA_WORK/NEXT-STEPS.txt"
  {
    printf '%s — private acceptance session / 私有验收会话\n\n' "$qa_case"
    printf 'QA helper override: %s\n' "$qa_wrapper"
    printf 'Real helper restore path: %s\n' "$OMD_CALENDAR_HELPER"
    printf 'Private evidence: %s/fault/calendar-native-private-results\n\n' "$OMD_QA_WORK"
    printf '1. Paste THIS session wrapper into Settings → OMD Home → Calendar → Advanced Calendar helper → Helper override.\n'
    printf '2. Create ONE new OMD QA unknown result event; Destination → Vault + OMD QA A. Click Save ONCE.\n'
    if [ "$qa_case" = N09A ]; then
      printf '   Use local time 2027-01-06 14:00–15:00, All day off.\n'
    else
      printf '   Use local time 2027-01-07 14:00–15:00, All day off.\n'
    fi
    printf '3. Immediately restore the real helper path above. Do not Save again.\n'
    if [ "$qa_case" = N09A ]; then
      printf '   In the linked note under ## Notes, add OMD-N09-A-BODY-KEEP; do not edit YAML. Keep a private before-recovery copy.\n'
    else
      printf '   In the linked note under ## Notes, add OMD-N09-B-BODY-KEEP; do not edit YAML. Keep a private before-recovery copy.\n'
    fi
    printf '4. Keep the note/body, restart Obsidian BEFORE the first explicit Sync, and verify Calendar write not confirmed still blocks editing/Save/Recreate.\n'
    if [ "$qa_case" = N09A ]; then
      printf '5. N09A: leave the Apple Calendar event unchanged; choose Retry full sync. Expect one clean linked note and one Calendar event.\n'
    else
      printf '5. N09B: before the first explicit Sync, change ONLY the title in Apple Calendar to OMD QA N09-B Calendar edited. Sync, open Review Calendar write, then choose Use calendar version. No Use note version is allowed.\n'
    fi
    printf '6. Sync twice more and restart; confirm one event, one linked note, correct identity and preserved body.\n\n'
    printf 'This preparation performed no write. New sessions retire older new-style wrappers; consumed wrappers reject writes.\n'
    printf 'Earlier packages have no session guard: restore the real helper and never reuse those old wrapper paths.\n'
    printf 'Do not relaunch Prepare merely to copy a path; use this file or the still-open copy menu.\n'
    printf 'Keep this file and all JSON/screenshots private. Never delete fault/ or rearm an unknown result.\n'
  } > "$qa_steps" || return 1
  qa_pointer_tmp=$(mktemp "$qa_base/.current-n09.XXXXXX") || return 1
  if ! printf '%s\n' "$OMD_QA_WORK/fault" > "$qa_pointer_tmp" || ! mv -f "$qa_pointer_tmp" "$OMD_QA_ACTIVE_N09"; then
    rm -f "$qa_pointer_tmp"
    return 1
  fi
  printf '\nActive session: %s\nInstructions: %s\n' "$qa_case" "$qa_steps"
  printf 'Finder → Go → Go to Folder (⇧⌘G): %s\n' "$OMD_QA_WORK"
  printf '先恢复真实 helper，再重启检查未知状态；首次 Sync 前按本次 A/B 说明操作。\n'
  while :; do
    printf '\nCopy path explicitly: w/c = THIS wrapper; r = real helper restore path; q/Return = finish: '
    IFS= read -r qa_copy || break
    case "$qa_copy" in
      w|c) qa_copy_path=$qa_wrapper ;;
      r) qa_copy_path=$OMD_CALENDAR_HELPER ;;
      q|n|'') break ;;
      *) echo 'Choose w, r or q.'; continue ;;
    esac
    if [ -x /usr/bin/pbcopy ] && printf '%s' "$qa_copy_path" | /usr/bin/pbcopy; then
      printf 'Copied: %s\n' "$qa_copy_path"
    else
      printf 'Clipboard unavailable; copy this path from NEXT-STEPS.txt: %s\n' "$qa_copy_path" >&2
    fi
  done
}

if [ -n "$qa_requested_case" ]; then
  prepare_n09 "$qa_requested_case"
  exit 0
fi

while :; do
  printf '\nCalendar QA — read README.md for the full nine-case plan.\n'
  printf '1  Verify / 查看已校验包\n'
  printf '2  N05 — Future-series protocol write / 后续重复事件协议写入\n'
  printf '3  N09 — Prepare one response-drop / 准备单次响应丢失\n'
  printf '4  N08 — Serve read-only fixture / 只读订阅本机服务\n'
  printf '5  N05-B — Read-only snapshots / 外部重复事件只读快照\n'
  printf '6  Check this Terminal Calendar access / 工具宿主只读授权预检\n'
  printf 'q  Quit / 退出\nChoose / 选择: '
  IFS= read -r qa_choice || break
  case "$qa_choice" in
    1) printf 'Fixtures: %s/fixtures\nReal helper: %s\n' "$qa_kit" "$OMD_CALENDAR_HELPER"; cat build-info.json ;;
    2)
      printf '\nN05 makes ONE real write: rename occurrence 3 onward in the unchanged six-event test series.\n'
      if require_test_account && require_python && private_work; then
        if /bin/sh "$qa_kit/tools/n05-future.sh"; then
          :
        else
          qa_n05_status=$?
          if [ "$qa_n05_status" -eq 78 ]; then
            printf '\nN05 BLOCKED before write: this attempt sent no upsert. Check this Terminal Calendar access (menu 6); keep all evidence and do NOT rerun this attempt.\n' >&2
          else
            printf '\nN05 stopped: a write may have committed or prior evidence already exists. Preserve results and reconcile before any further write; do NOT rerun.\n' >&2
          fi
        fi
      fi ;;
    3)
      printf 'Case: a/N09A = matching result; b/N09B = externally changed result; anything else cancels: '
      IFS= read -r qa_case_choice || break
      case "$qa_case_choice" in a|N09A) qa_case=N09A ;; b|N09B) qa_case=N09B ;; *) echo 'Cancelled.'; continue ;; esac
      if ! prepare_n09 "$qa_case"; then
        printf '\nN09 preparation stopped. Preserve any private results; restore the real helper before continuing.\n' >&2
      fi ;;
    4)
      printf '\nCreates a fresh local-only subscription URL and name. Copy the address printed below; keep old subscriptions intact.\nCalendar → File → New Calendar Subscription. Ctrl+C stops this server.\n'
      if require_python; then
        "$OMD_QA_PYTHON" "$qa_kit/tools/n08-serve.py"
      fi ;;
    5)
      printf '\nN05-B reads only; it never changes or recreates Calendar events.\n'
      printf '1 Before editing / 修改前\n2 After editing in Calendar / Calendar 修改后\n3 After OMD Sync / OMD 同步后\nSnapshot stage: '
      IFS= read -r qa_stage_choice
      case "$qa_stage_choice" in
        1) qa_stage=before-edit ;;
        2) qa_stage=after-edit ;;
        3) qa_stage=after-sync ;;
        *) echo 'Cancelled; choose a valid snapshot stage next time.'; continue ;;
      esac
      if require_test_account 'OMD QA Future External' && require_python && private_work; then
        if ! /bin/sh "$qa_kit/tools/n05-external-snapshot.sh" "$qa_stage"; then
          printf '\nN05-B stopped. Preserve the private snapshot; inspect Calendar before continuing. No repair was attempted.\n' >&2
        fi
      fi ;;
    6)
      printf '\nChecks Calendar access from THIS tool host. Obsidian access does not establish Terminal access. This may request Calendar permission; never use it to verify revocation.\n'
      if require_test_account && require_python && private_work; then
        qa_access_records=$(mktemp -d "$OMD_QA_WORK/evidence/access-check.XXXXXX")
        if "$OMD_CALENDAR_HELPER" calendars > "$qa_access_records/calendars.json" 2> "$qa_access_records/calendars.stderr"; then
          if "$OMD_QA_PYTHON" - "$qa_access_records/calendars.json" <<'PY'
import json, sys
from pathlib import Path
response = json.loads(Path(sys.argv[1]).read_text())
if not isinstance(response, dict) or response.get("ok") is not True or not isinstance(response.get("calendars"), list):
    raise SystemExit("Stop: Calendar access response is not a valid successful listing")
PY
          then
            printf 'Terminal Calendar read check passed. No event write was sent. This does not resolve prior unknown writes or prove Obsidian permissions.\n'
          else
            printf 'Calendar access check BLOCKED: invalid response. No event write was sent. Keep private records.\n' >&2
          fi
        else
          printf 'Calendar access check BLOCKED. No event write was sent. Check the actual Terminal/tool host in System Settings → Privacy & Security → Calendars, then fully quit and reopen that host if needed. Preserve private stderr; do not reset system permissions automatically.\n' >&2
        fi
      fi ;;
    q|Q) break ;;
    *) echo 'Choose 1, 2, 3, 4, 5, 6 or q.' ;;
  esac
done
