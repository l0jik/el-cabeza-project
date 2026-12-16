#!/usr/bin/env bash
# One chunk of the complexity study: four workers (one per core: the AI
# thinks against the clock, so more at once would weaken it), each going
# through the jobs in turn until the chunk's minutes run out. A job's
# items are a shared queue (run.mjs), so a worker that finds nothing left
# in one job goes straight on to the next while the others finish theirs;
# a job already done ends at once; one stopped by the clock is resumed by
# the next chunk, an AI game where it was (its worker's checkpoint).
#
#   research/complexity/chunk.sh <minutes> [job ...]
#
# Workers write to live/ (not kept by git, so the checkout stays clean
# while they run); every 30 minutes and at the end, live/ is copied to
# results/ (without the claims, which only mean something while workers
# run) and committed and pushed ([skip ci]: results only). On a fresh
# machine live/ starts as a copy of results/, the last commit, so at most
# half an hour of work is ever lost. Workers' own logs go to
# $COMPLEXITY_LOGS (default: the system's temp folder).
set -u
cd "$(dirname "$0")/../.."
ROOT=research/complexity
LIVE=$ROOT/live
KEEP=$ROOT/results
MIN=${1:-110}
shift || true
JOBS=${*:-random-19 random-10 random-std positions-19 positions-10 positions-std ai-19 ai-std}
LOGS=${COMPLEXITY_LOGS:-${TMPDIR:-/tmp}/complexity-logs}
mkdir -p "$LOGS"
if [ ! -f "$LIVE/setup.json" ]; then
  mkdir -p "$LIVE"
  cp -R "$KEEP"/. "$LIVE"/
fi
# (No worker runs now, so no claim is held: a claimed item not done was
# left by a worker stopped mid-item, and is free again.)
rm -rf "$LIVE/.claims"
export COMPLEXITY_RESULTS="$PWD/$LIVE"
CHUNKLOG=$LIVE/chunks.log
stamp() { date -u +%FT%TZ; }

sync_results() {
  # live/ -> results/ (whole files: they only grow, and a finished game's
  # checkpoint is gone from both), then commit and push.
  rm -rf "$KEEP.tmp" && cp -R "$LIVE" "$KEEP.tmp" && rm -rf "$KEEP.tmp/.claims" && find "$KEEP.tmp" -mindepth 1 -type f -name "*.tmp" -delete && rm -rf "$KEEP" && mv "$KEEP.tmp" "$KEEP"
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
WORKERS=""
for w in 0 1 2 3; do
  (
    for job in $JOBS; do
      LEFT=$(( (END - $(date +%s)) / 60 ))
      if [ "$LEFT" -lt 2 ]; then break; fi
      node $ROOT/run.mjs "$job" "$w" "$LEFT" >> "$LOGS/$job.w$w.log" 2>&1
    done
  ) &
  WORKERS="$WORKERS $!"
done
# A stop (kill this script's process): the job loops end, and the workers
# finish the turn in hand, save and leave, before the last copy is made.
STOPPED=0
stop_all() { STOPPED=1; kill $SYNCER $WORKERS 2>/dev/null; pkill -TERM -f "$ROOT/run.mjs" 2>/dev/null; }
trap stop_all TERM INT
wait $WORKERS
if [ "$STOPPED" = 1 ]; then
  for k in $(seq 1 120); do pgrep -f "$ROOT/run.mjs" >/dev/null || break; sleep 1; done
  echo "$(stamp) stopped by hand" >> "$CHUNKLOG"
fi
kill "$SYNCER" 2>/dev/null
node $ROOT/run.mjs status | sed "s/^/$(stamp) /" >> "$CHUNKLOG"
sync_results
node $ROOT/run.mjs status
