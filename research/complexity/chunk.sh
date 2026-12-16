#!/usr/bin/env bash
# One chunk of the complexity study: each job in turn, four workers at a
# time (one per core: the AI thinks against the clock, so more at once
# would weaken it), until the chunk's minutes run out. A job already done
# ends at once; one stopped by the clock is resumed by the next chunk.
#
#   research/complexity/chunk.sh <minutes> [job ...]
#
# Workers' own logs go to $COMPLEXITY_LOGS (default: the system's temp
# folder); a line per job and the status at the end go to
# results/chunks.log, which is kept.
set -u
cd "$(dirname "$0")/../.."
MIN=${1:-110}
shift || true
JOBS=${*:-random-19 random-10 positions-19 positions-10 ai-19 ai-10}
LOGS=${COMPLEXITY_LOGS:-${TMPDIR:-/tmp}/complexity-logs}
mkdir -p "$LOGS" research/complexity/results
CHUNKLOG=research/complexity/results/chunks.log
END=$(( $(date +%s) + MIN * 60 ))
echo "$(date -u +%FT%TZ) chunk of $MIN min: $JOBS" >> "$CHUNKLOG"
for job in $JOBS; do
  LEFT=$(( (END - $(date +%s)) / 60 ))
  if [ "$LEFT" -lt 2 ]; then break; fi
  echo "$(date -u +%FT%TZ) $job: $LEFT min" >> "$CHUNKLOG"
  for w in 0 1 2 3; do
    node research/complexity/run.mjs "$job" "$w" "$LEFT" >> "$LOGS/$job.w$w.log" 2>&1 &
  done
  wait
done
node research/complexity/run.mjs status | sed "s/^/$(date -u +%FT%TZ) /" | tee -a "$CHUNKLOG"
