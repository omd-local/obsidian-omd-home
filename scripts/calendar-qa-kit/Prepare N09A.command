#!/bin/sh
set -eu
qa_kit=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
if [ "$#" -eq 1 ] && [ "$1" = --verify-only ]; then
  exec /bin/sh "$qa_kit/Start Calendar QA.command" --verify-only
fi
[ "$#" -eq 0 ] || { echo 'Usage: Prepare N09A.command [--verify-only]' >&2; exit 1; }
exec /bin/sh "$qa_kit/Start Calendar QA.command" --prepare-n09 N09A
