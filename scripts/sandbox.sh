#!/usr/bin/env bash
# On-demand test bb for this plugin: a fresh, throwaway bb on free ports with
# its own data dir, onboarding skipped, the plugin installed from the working
# tree and a demo thread with an agent reply. UI checks and screenshots run
# against it, never against your real bb.
#
#   scripts/sandbox.sh up         create it (or reuse the running one), install, seed
#   scripts/sandbox.sh install    rebuild and reinstall the plugin after a change
#   scripts/sandbox.sh url        print the demo thread's URL
#   scripts/sandbox.sh status     show where it runs
#   scripts/sandbox.sh bb ...     run any bb command against it
#   scripts/sandbox.sh down       stop it and delete its data
#
# scripts/screenshots.sh drives it with agent-browser.
# Env: BB_APP_JS (path to bb-app.js; found from the bb on PATH by default),
#      SANDBOX_PROVIDER / SANDBOX_MODEL (agent for the demo reply; claude-code / haiku).
set -euo pipefail

PLUGIN_DIR="$(cd "$(dirname "$0")/.." && pwd)"
STATE="$PLUGIN_DIR/.sandbox/state.env"

find_app() {
  if [ -n "${BB_APP_JS:-}" ]; then echo "$BB_APP_JS"; return; fi
  local version app
  version="$(bb --version)"
  for app in "$HOME"/.bb/app-versions/"$version"/node_modules/bb-app/dist/bb-app.js \
    "$HOME"/.bb-machines/*/app-versions/"$version"/node_modules/bb-app/dist/bb-app.js; do
    [ -f "$app" ] && { echo "$app"; return; }
  done
  echo "bb-app.js for bb $version not found; set BB_APP_JS" >&2
  exit 1
}

free_port() {
  python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])'
}

load() { [ -f "$STATE" ] && . "$STATE"; }
up_now() { [ -n "${URL:-}" ] && curl -fs -o /dev/null --max-time 2 "$URL/"; }

# The calling thread's ids and data dir would point the CLI at the real bb.
sbb() {
  env -u BB_THREAD_ID -u BB_PROJECT_ID -u BB_ENVIRONMENT_ID -u BB_THREAD_STORAGE \
    BB_DATA_DIR="$DIR" BB_SERVER_URL="$URL" BB_HOST_DAEMON_PORT="$DAEMON_PORT" bb "$@"
}

json_field() {
  python3 -c 'import json,sys; d=json.load(sys.stdin); print(d.get(sys.argv[1]) or d.get("thread", {}).get(sys.argv[1]) or "")' "$1"
}

# A fresh bb has one machine: this one, enrolled by its own host daemon.
server_host_id() {
  sbb host list --json | python3 -c 'import json,sys; print(next(h["id"] for h in json.load(sys.stdin) if h["status"] == "connected"))'
}

install_plugin() {
  (cd "$PLUGIN_DIR" && bb plugin build >/dev/null)
  sbb plugin install "$PLUGIN_DIR" --yes >/dev/null
  echo "installed $(cd "$PLUGIN_DIR" && node -p 'require("./package.json").version') from the working tree"
}

# A real agent turn, so the reply is a genuine assistant message. Its text is
# fixed by scripts/demo/reply.md; any provider that follows the prompt works.
seed() {
  local root="$DIR/demo-project" host project thread
  mkdir -p "$root"
  host="$(server_host_id)"
  project="$(sbb project create --name "Product API" --root "$root" --machine "$host" --json | json_field id)"
  {
    echo "Reply with exactly the Markdown between the lines below, nothing else, and do not use any tools."
    echo
    echo "---"
    cat "$PLUGIN_DIR/scripts/demo/reply.md"
    echo "---"
  } >"$DIR/demo-prompt.md"
  thread="$(sbb thread spawn --project "$project" --environment "$root" \
    --provider "${SANDBOX_PROVIDER:-claude-code}" --model "${SANDBOX_MODEL:-haiku}" \
    --title "Cache product reads" --prompt-file "$DIR/demo-prompt.md" --json | json_field id)"
  sbb thread wait "$thread" --timeout 180 >/dev/null
  sbb thread read "$thread" >/dev/null
  if ! sbb thread output "$thread" | grep -q "Question for you"; then
    echo "the demo reply does not match scripts/demo/reply.md; see thread $thread" >&2
    exit 1
  fi
  {
    echo "PROJECT_ID=$project"
    echo "THREAD_ID=$thread"
    echo "THREAD_URL=$URL/projects/$project/threads/$thread"
  } >>"$STATE"
}

cmd_up() {
  load || true
  if up_now; then echo "sandbox already running at $URL"; return; fi
  rm -rf "$PLUGIN_DIR/.sandbox"
  mkdir -p "$PLUGIN_DIR/.sandbox"
  local tmp="${TMPDIR:-/tmp}"
  DIR="$(mktemp -d "${tmp%/}/bb-sandbox-inline-response.XXXXXX")"
  PORT="$(free_port)"
  DAEMON_PORT="$(free_port)"
  URL="http://127.0.0.1:$PORT"
  local app
  app="$(find_app)"
  {
    echo "DIR=$DIR"
    echo "PORT=$PORT"
    echo "DAEMON_PORT=$DAEMON_PORT"
    echo "URL=$URL"
    echo "APP=$app"
  } >"$STATE"
  # A session of its own, so it outlives this shell and the agent's command.
  BB_SKIP_ONBOARDING=1 perl -MPOSIX -e 'POSIX::setsid(); exec @ARGV' \
    node "$app" --data-dir "$DIR" --server-port "$PORT" --host-daemon-port "$DAEMON_PORT" \
    --bundled --no-in-app-updates start </dev/null >"$DIR/server.log" 2>&1 &
  for _ in $(seq 1 60); do up_now && break; sleep 1; done
  up_now || { echo "sandbox did not start; see $DIR/server.log" >&2; exit 1; }
  for _ in $(seq 1 30); do sbb host list 2>/dev/null | grep -q connected && break; sleep 1; done
  echo "sandbox running at $URL (data: $DIR)"
  install_plugin
  seed
  load
  echo "demo thread: $THREAD_URL"
}

cmd_down() {
  load || { echo "no sandbox"; return; }
  node "$APP" --data-dir "$DIR" stop >/dev/null 2>&1 || true
  for _ in $(seq 1 15); do up_now || break; sleep 1; done
  up_now && { echo "sandbox still running at $URL" >&2; exit 1; }
  rm -rf "$DIR" "$PLUGIN_DIR/.sandbox"
  echo "sandbox stopped and deleted"
}

need_up() { load && up_now || { echo "no sandbox running; run scripts/sandbox.sh up" >&2; exit 1; }; }

case "${1:-}" in
  up) cmd_up ;;
  install) need_up; install_plugin ;;
  url) need_up; echo "$THREAD_URL" ;;
  status) if load && up_now; then cat "$STATE"; else echo "no sandbox running"; fi ;;
  bb) shift; need_up; sbb "$@" ;;
  down) cmd_down ;;
  *) sed -n '2,16p' "$0"; exit 2 ;;
esac
