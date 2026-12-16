#!/usr/bin/env bash
# One chunk of the complexity study: each job in turn, four workers at a
# time (one per core: the AI thinks against the clock, so more at once
# would weaken it), until the chunk's minutes run out. A job already done
# ends at once; one stopped by the clock is resumed by the next chunk.
#
#   research/complexity/chunk.sh <minutes> [job ...]
#
# Workers write to live/ (not kept by git, so the checkout stays clean
# while they run); every 30 minutes, after each job and at the end, live/
# is copied to results/ and committed and pushed ([skip ci]: results
# only). On a fresh machine live/ starts as a copy of results/, the last
# commit, so at most half an hour of work is ever lost. Workers' own logs
# go to $COMPLEXITY_LOGS (default: the system's temp folder).
set -u
cd "$(dirname "$0")/../.."
ROOT=research/complexity
LIVE=$ROOT/live
KEEP=$ROOT/results
MIN=${1:-110}
shift || true
JOBS=${*:-random-19 random-10 positions-19 positions-10 ai-19 ai-10}
LOGS=${COMPLEXITY_LOGS:-${TMPDIR:-/tmp}/complexity-logs}
mkdir -p "$LOGS"
if [ ! -f "$LIVE/setup.json" ]; then
  mkdir -p "$LIVE"
  cp -R "$KEEP"/. "$LIVE"/
fi
export COMPLEXITY_RESULTS="$PWD/$LIVE"
CHUNKLOG=$LIVE/chunks.log
stamp() { date -u +%FT%TZ; }

sync_results() {
  # live/ -> results/ (whole files: they only grow, and a finished game's
  # checkpoint is gone from both), then commit and push.
  rm -rf "$KEEP.tmp" && cp -R "$LIVE" "$KEEP.tmp" && find "$KEEP.tmp" -mindepth 1 -type f -name "*.tmp" -delete && rm -rf "$KEEP" && mv "$KEEP.tmp" "$KEEP"
  git add -A "$KEEP"
  if git diff --cached --quiet -- "$KEEP"; then return 0; fi
  local status
  status=$(node $ROOT/run.mjs status | paste -sd ';' -)
  git commit -q -m "Complexity study: results so far [skip ci]" -m "$status" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01MBPPNbw7PWwvpcuEmuKfZK" -- "$KEEP" || return 1
  for i in 0 1 2 3; do
    if git push -q origin HEAD 2>>"$LOGS/push.log"; then return 0; fi
    sleep $((2 ** (i + 1)))
  done
  echo "$(stamp) push failed" >> "$CHUNKLOG"
}

END=$(( $(date +%s) + MIN * 60 ))
echo "$(stamp) chunk of $MIN min: $JOBS" >> "$CHUNKLOG"
( while sleep 1800; do sync_results; done ) &
SYNCER=$!
for job in $JOBS; do
  LEFT=$(( (END - $(date +%s)) / 60 ))
  if [ "$LEFT" -lt 2 ]; then break; fi
  echo "$(stamp) $job: $LEFT min" >> "$CHUNKLOG"
  for w in 0 1 2 3; do
    node $ROOT/run.mjs "$job" "$w" "$LEFT" >> "$LOGS/$job.w$w.log" 2>&1 &
  done
  wait $(jobs -p | grep -v "^$SYNCER$")
  sync_results
done
kill "$SYNCER" 2>/dev/null
node $ROOT/run.mjs status | sed "s/^/$(stamp) /" >> "$CHUNKLOG"
sync_results
node $ROOT/run.mjs status
