#!/usr/bin/env bash
# Run ContextReel isolated from the rest of the computer (Linux, needs bubblewrap).
#
#   scripts/sandbox.sh demo                 no network, no API keys
#   scripts/sandbox.sh create brief.json
#   scripts/sandbox.sh --red serve          network allowed; .env is readable
#
# Inside: system and repository are read-only, the home folder is empty and temporary, and only
# the data folder can be written. Files named in the arguments are readable, nothing else is.
set -euo pipefail

ROOT="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/.." && pwd)"
DATA="${CONTEXTREEL_DATA_DIR:-$ROOT/data}"
CACHE="$HOME/.cache/hyperframes"
fail() { echo "Error: $*" >&2; exit 1; }

[ "$(uname -s)" = Linux ] || fail "el modo aislado solo funciona en Linux."
command -v bwrap >/dev/null || fail "falta bubblewrap (por ejemplo: sudo apt install bubblewrap)."
# Version managers put a launcher in the PATH: ask Node for its real binary.
NODE="$(node -p process.execPath 2>/dev/null)" || fail "falta Node.js en el PATH."

RED=0
if [ "${1:-}" = "--red" ]; then RED=1; shift; fi
[ $# -gt 0 ] || fail "indica un comando, por ejemplo: scripts/sandbox.sh demo"
for arg in "$@"; do
  case "$arg" in --data-dir|--data-dir=*) fail "usa CONTEXTREEL_DATA_DIR en lugar de --data-dir." ;; esac
done
[ "$RED" = 1 ] || [ "$1" != serve ] || fail "el estudio necesita la red local: scripts/sandbox.sh --red serve"
[ -d "$CACHE/chrome" ] || fail "falta el Chrome de HyperFrames; descárgalo una vez con: pnpm exec hyperframes browser ensure"
mkdir -p "$DATA"
DATA="$(readlink -f "$DATA")"

BOX=/tmp/casa
args=(
  --die-with-parent --new-session --unshare-all --clearenv
  --ro-bind /usr /usr --proc /proc --dev /dev --tmpfs /tmp --dir "$BOX"
  --ro-bind "$ROOT" "$ROOT" --bind "$DATA" "$DATA"
  --ro-bind "$NODE" /tmp/bin/node
  --ro-bind "$CACHE/chrome" "$BOX/.cache/hyperframes/chrome"
  --setenv HOME "$BOX" --setenv PATH /tmp/bin:/usr/local/bin:/usr/bin:/bin
  --setenv LANG "${LANG:-C.UTF-8}" --setenv CONTEXTREEL_DATA_DIR "$DATA"
  --chdir "$ROOT"
)
for dir in bin sbin lib lib64 lib32; do
  if [ -L "/$dir" ]; then args+=(--symlink "$(readlink "/$dir")" "/$dir")
  elif [ -d "/$dir" ]; then args+=(--ro-bind "/$dir" "/$dir"); fi
done
for path in /etc/fonts /etc/ld.so.cache /etc/alternatives /etc/passwd; do
  if [ -e "$path" ]; then args+=(--ro-bind "$path" "$path"); fi
done
for dir in fonts tts; do
  if [ -d "$CACHE/$dir" ]; then args+=(--ro-bind "$CACHE/$dir" "$BOX/.cache/hyperframes/$dir"); fi
done
# Python packages installed with `pip install --user` (Kokoro).
site="$(python3 -c 'import site; print(site.getusersitepackages())' 2>/dev/null || true)"
if [ -n "$site" ] && [ -d "$site" ]; then args+=(--ro-bind "$site" "$BOX${site#"$HOME"}"); fi

# Settings that are not secrets.
for name in CONTEXTREEL_TTS CONTEXTREEL_TTS_SPEED CONTEXTREEL_JOB_TIMEOUT_MS CONTEXTREEL_LOCAL_TTS_MAX_CHARS CONTEXTREEL_PORT; do
  if [ -n "${!name:-}" ]; then args+=(--setenv "$name" "${!name}"); fi
done
if [ "$RED" = 1 ]; then
  args+=(--share-net)
  for path in /etc/resolv.conf /etc/hosts /etc/nsswitch.conf /etc/ssl /etc/ca-certificates; do
    if [ -e "$path" ]; then args+=(--ro-bind "$(readlink -f "$path")" "$path"); fi
  done
elif [ -e "$ROOT/.env" ]; then
  args+=(--ro-bind /dev/null "$ROOT/.env")
fi

# Input files given by the user, resolved to absolute read-only paths.
cmd=()
for arg in "$@"; do
  if [ -f "$arg" ]; then
    arg="$(readlink -f "$arg")"
    case "$arg" in "$ROOT"/*) ;; *) args+=(--ro-bind "$arg" "$arg") ;; esac
  fi
  cmd+=("$arg")
done
exec bwrap "${args[@]}" /tmp/bin/node "$ROOT/src/cli.js" "${cmd[@]}"
