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
printf '\nPackage identity — compare source_commit with your accepted plugin package:\n'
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
if [ "${1:-}" = --verify-only ]; then
  trap - 0
  exit 0
fi
if [ "$#" -ne 0 ]; then echo 'Usage: Start Calendar QA.command [--verify-only]' >&2; exit 1; fi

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

while :; do
  printf '\nCalendar QA — read README.md for the full nine-case plan.\n'
  printf '1  Verify / 查看已校验包\n'
  printf '2  N05 — Future-series protocol write / 后续重复事件协议写入\n'
  printf '3  N09 — Prepare one response-drop / 准备单次响应丢失\n'
  printf '4  N08 — Serve read-only fixture / 只读订阅本机服务\n'
  printf '5  N05-B — Read-only snapshots / 外部重复事件只读快照\n'
  printf 'q  Quit / 退出\nChoose / 选择: '
  IFS= read -r qa_choice || break
  case "$qa_choice" in
    1) printf 'Fixtures: %s/fixtures\nReal helper: %s\n' "$qa_kit" "$OMD_CALENDAR_HELPER"; cat build-info.json ;;
    2)
      printf '\nN05 makes ONE real write: rename occurrence 3 onward in the unchanged six-event test series.\n'
      if require_test_account && require_python && private_work; then
        if ! /bin/sh "$qa_kit/tools/n05-future.sh"; then
          printf '\nN05 stopped. A write may already have committed. Inspect private results and Calendar; do NOT rerun.\n' >&2
        fi
      fi ;;
    3)
      printf '\nN09 prepares a wrapper; it does not create an event now. Use it for ONE Save in Obsidian, then restore the real helper.\n'
      if require_test_account && require_python && private_work; then
        if ! /bin/sh "$qa_kit/tools/n09-prepare.sh"; then
          printf '\nN09 preparation stopped. Preserve fault/; restore the real helper before continuing.\n' >&2
        fi
      fi ;;
    4)
      printf '\nServes only synthetic fixtures at http://127.0.0.1:8765/read-only.ics.\nCalendar → File → New Calendar Subscription. Ctrl+C stops this server.\n'
      if require_python; then
        "$OMD_QA_PYTHON" -m http.server 8765 --bind 127.0.0.1 --directory "$qa_kit/fixtures"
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
    q|Q) break ;;
    *) echo 'Choose 1, 2, 3, 4, 5 or q.' ;;
  esac
done
