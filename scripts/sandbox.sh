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
DATA="$(readlink -m "$DATA")"
# The data folder is the only writable place: it must not expose the home folder, the code or files
# that belong to something else.
within() { [ "$2" = / ] || [ "$1" = "$2" ] || [[ "$1" == "$2"/* ]]; }
for path in "$ROOT" "$(readlink -f "$HOME")" "$(readlink -m "$CACHE")" "$NODE" /usr /etc /proc /dev /tmp; do
  if within "$path" "$DATA"; then fail "la carpeta de datos no puede contener $path: usa una carpeta dedicada."; fi
done
for path in "$ROOT" "$(readlink -m "$CACHE")" /usr /etc /proc /dev; do
  if within "$DATA" "$path" && ! within "$DATA" "$ROOT/data"; then fail "la carpeta de datos no puede estar dentro de $path (salvo data/)."; fi
done
if [ -e "$DATA" ] && [ ! -d "$DATA/projects" ] && [ -n "$(ls -A "$DATA")" ]; then
  fail "la carpeta de datos ya tiene otros archivos: usa una vacía o una de ContextReel."
fi
mkdir -p "$DATA"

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
# Whisper models already downloaded, only for --listen. Nothing else of that cache is visible.
case " $* " in *" --listen "*)
  hub="${HF_HUB_CACHE:-${HF_HOME:-$HOME/.cache/huggingface}/hub}"
  hub="$(readlink -m "$hub")"
  for model in small medium; do
    dir="$hub/models--Systran--faster-whisper-$model"
    [ -d "$dir" ] || continue
    args+=(--ro-bind "$dir" "$BOX/.cache/huggingface/hub/${dir#"$hub"/}")
    # Some versions keep the files in a folder shared by every model.
    while IFS= read -r link; do
      real="$(readlink -f "$link")"
      if [ -f "$real" ] && within "$real" "$hub" && ! within "$real" "$dir"; then args+=(--ro-bind "$real" "$BOX/.cache/huggingface/hub/${real#"$hub"/}"); fi
    done < <(find "$dir" -type l)
    if [ "$model" = "${CONTEXTREEL_WHISPER_MODEL:-small}" ]; then args+=(--setenv HF_HUB_OFFLINE 1); fi
  done ;;
esac
# Python packages installed with `pip install --user` (Kokoro).
site="$(python3 -c 'import site; print(site.getusersitepackages())' 2>/dev/null || true)"
if [ -n "$site" ] && [ -d "$site" ]; then args+=(--ro-bind "$site" "$BOX${site#"$HOME"}"); fi

# Settings that are not secrets.
for name in CONTEXTREEL_RENDERER CONTEXTREEL_TTS CONTEXTREEL_TTS_SPEED CONTEXTREEL_WHISPER_MODEL CONTEXTREEL_JOB_TIMEOUT_MS CONTEXTREEL_LOCAL_TTS_MAX_CHARS CONTEXTREEL_PORT; do
  if [ -n "${!name:-}" ]; then args+=(--setenv "$name" "${!name}"); fi
done
if [ "$RED" = 1 ]; then
  args+=(--share-net)
  for path in /etc/resolv.conf /etc/hosts /etc/nsswitch.conf /etc/ssl /etc/ca-certificates; do
    if [ -e "$path" ]; then args+=(--ro-bind "$(readlink -f "$path")" "$path"); fi
  done
else
  # Hide .env behind an empty file. A link that leaves the repository is already unreachable.
  env_file="$(readlink -m "$ROOT/.env")"
  if [ -f "$env_file" ] && within "$env_file" "$ROOT"; then
    exec 3</dev/null
    args+=(--ro-bind-data 3 "$env_file")
  fi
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
