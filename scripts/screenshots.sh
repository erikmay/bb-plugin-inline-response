#!/usr/bin/env bash
# Retake the marketplace screenshots in screenshots/ on an on-demand sandbox bb
# (scripts/sandbox.sh) with agent-browser: light mode, device pixel ratio 2,
# the thread pane only, 1600 px wide. Starts the sandbox if none runs; stops
# and deletes it afterwards unless KEEP_SANDBOX=1.
#
#   scripts/screenshots.sh            all screenshots
#   scripts/screenshots.sh respond-menu add-comment   only these
set -euo pipefail

PLUGIN_DIR="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$PLUGIN_DIR/screenshots"
SANDBOX="$PLUGIN_DIR/scripts/sandbox.sh"
PAGE_JS="$PLUGIN_DIR/scripts/demo/page.js"
S="inline-response-shots-$$"
WANT=("$@")

started=0
if ! "$SANDBOX" status >/dev/null 2>&1 || "$SANDBOX" status | grep -q "no sandbox"; then
  "$SANDBOX" up
  started=1
fi
cleanup() {
  agent-browser --session "$S" close >/dev/null 2>&1 || true
  if [ "$started" = 1 ] && [ "${KEEP_SANDBOX:-0}" != 1 ]; then "$SANDBOX" down; fi
}
trap cleanup EXIT

ab() { agent-browser --session "$S" "$@"; }
# Runs page.js, then an expression, and prints its value.
ev() { ab eval "$(cat "$PAGE_JS") $1" | python3 -c 'import json,sys; print(json.loads(sys.stdin.read()))'; }
wanted() { [ "${#WANT[@]}" = 0 ] || printf '%s\n' "${WANT[@]}" | grep -qx "$1"; }

select_passage() {
  local p; read -r -a p <<<"$(ev "__ir.passage($(printf '%s' "$1" | python3 -c 'import json,sys; print(json.dumps(sys.stdin.read()))'))")"
  ab mouse move "${p[0]}" "${p[1]}" >/dev/null
  ab mouse down left >/dev/null
  ab mouse move "${p[2]}" "${p[3]}" --steps 12 >/dev/null
  ab mouse up left >/dev/null
  ab wait 400 >/dev/null
}

respond() {
  select_passage "$1"
  ab press r >/dev/null
  ab wait "[data-inline-response-card]" >/dev/null
  ab keyboard type "$2" >/dev/null
}

shot() {
  local name="$1" top="$2" bottom="$3"
  wanted "$name" || return 0
  ev "__ir.frame($top, $bottom)" >/dev/null
  ab screenshot "#__ir_frame" "$OUT/$name.png" >/dev/null
  echo "screenshots/$name.png $(sips -g pixelWidth -g pixelHeight "$OUT/$name.png" 2>/dev/null | awk '/pixel/ {printf "%s ", $2}')"
}

. "$PLUGIN_DIR/.sandbox/state.env"

ab set viewport 849 1000 2 >/dev/null
ab set media light >/dev/null
ab open "$THREAD_URL" >/dev/null
ab wait --text "Question for you" >/dev/null
# Collapse the sidebar; the thread pane is then 800 CSS px wide.
ab find role button click --name "Toggle sidebar (⌘ \\)" >/dev/null
ab wait 600 >/dev/null

KEYS="keyed by product ID and category"
TTL="a five-minute TTL acts as the safety net if a delete is missed"
FLAG="Ship behind a feature flag to 10 percent of traffic"

respond "$KEYS" "Add the locale, prices differ per market"
ab press Enter >/dev/null
respond "$FLAG" "Start at 5 percent, the checkout is fragile"
ab press Enter >/dev/null
ab wait 600 >/dev/null

# The selection menu with its single Respond action.
select_passage "$TTL"
ab wait 300 >/dev/null
shot respond-menu "$(( $(ev '__ir.top("reply")') - 10 ))" "$(( $(ev '__ir.bottom("reply")') + 44 ))"

# The comment card beside the passage.
ab press r >/dev/null
ab wait "[data-inline-response-card]" >/dev/null
ab keyboard type "Too long for prices, use 60 seconds there" >/dev/null
# The input can keep the scroll it had while the card grew; show the whole text.
ab press Home >/dev/null
ab press End >/dev/null
ab wait 300 >/dev/null
shot add-comment "$(( $(ev '__ir.top("reply")') - 10 ))" "$(( $(ev '__ir.top("composer")') + 70 ))"

# Three passages staged in the composer, with the overall feedback.
ab press Enter >/dev/null
ab wait 600 >/dev/null
ev "__ir.caretToEnd()" >/dev/null
ab keyboard type " Looks good. Prices change a few times a day, stock every few minutes." >/dev/null
# Off the pills, so no comment tooltip shows.
ab mouse move 600 20 >/dev/null
ab wait 600 >/dev/null
shot staged-comments "$(( $(ev '__ir.top("reply")') - 10 ))" "$(( $(ev '__ir.bottom("composer")') + 4 ))"

# Hovering a pill shows its passage and comment.
read -r -a pill <<<"$(ev "__ir.pill('Ship behind')")"
ab mouse move "${pill[0]}" "${pill[1]}" >/dev/null
ab wait 900 >/dev/null
shot comment-tooltip "$(( $(ev '__ir.top("reply")') - 10 ))" "$(( $(ev '__ir.bottom("composer")') + 4 ))"
