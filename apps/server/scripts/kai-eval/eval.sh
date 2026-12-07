#!/bin/sh
# npm run kai:eval [-- learner id]: every phase, then the report.
set -e
cd "$(dirname "$0")"
TSX=../../../../node_modules/.bin/tsx
[ -x "$TSX" ] || TSX="npx tsx"
$TSX run.ts openers "$@" && $TSX run.ts chats "$@" && $TSX run.ts edges "$@"
$TSX judge.ts openers && $TSX judge.ts chats && $TSX judge.ts edges
$TSX report.ts
