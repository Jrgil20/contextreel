#!/usr/bin/env bash
# Idempotent environment setup for ContextReel + optional dev-ai-toolkit on Linux/devboxes.
set -euo pipefail

HOME_DIR="${HOME:?HOME must be set}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TOOLKIT_DIR="${TOOLKIT_DIR:-$HOME_DIR/Jrgil20/dev-ai-toolkit}"
SKILLS_DIR="${SKILLS_DIR:-$HOME_DIR/.agents/skills}"
GEMINI_CONFIG_DIR="${GEMINI_CONFIG_DIR:-$HOME_DIR/.gemini/config}"

# 1. System dependencies: FFmpeg/FFprobe + libsndfile1 (for soundfile / Kokoro WAV output).
if ! command -v ffmpeg >/dev/null 2>&1 || ! command -v ffprobe >/dev/null 2>&1 || ! dpkg -s libsndfile1 >/dev/null 2>&1; then
  sudo apt-get update -y
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y ffmpeg libsndfile1
fi

# 2. Python dependencies: PyYAML (for dev-ai-toolkit) + kokoro-onnx & soundfile (local neural TTS).
if ! python3 -c "import yaml, kokoro_onnx, soundfile" >/dev/null 2>&1; then
  python3 -m pip install --no-input pyyaml==6.0.1 kokoro-onnx soundfile
fi

# 3. Link dev-ai-toolkit skills (when present) and this repository's contextreel-video skill.
mkdir -p "$SKILLS_DIR" "$GEMINI_CONFIG_DIR"

link_skill() {
  local src="${1%/}"
  [ -f "$src/SKILL.md" ] || return 0
  local name
  name="$(awk 'BEGIN{fm=0} /^---[[:space:]]*$/{fm++; next} fm==1 && /^name:[[:space:]]*/{sub(/^name:[[:space:]]*/, ""); gsub(/^["'\'']|["'\'']$/, ""); sub(/[[:space:]]*$/, ""); print; exit}' "$src/SKILL.md")"
  [ -n "$name" ] || name="$(basename "$src")"
  local dest="$SKILLS_DIR/$name"
  if [ -e "$dest" ] || [ -L "$dest" ]; then
    local cur
    cur="$(readlink "$dest" || true)"
    if [ "$cur" != "$src" ]; then
      echo "  [WARN] '$name' already exists at '$dest' (skipping to preserve existing files)."
    fi
  else
    ln -s "$src" "$dest"
  fi
}

if [ -d "$TOOLKIT_DIR" ]; then
  if [ -f "$TOOLKIT_DIR/.gitmodules" ] && [ ! -f "$TOOLKIT_DIR/external/cloudflare-security-audit/skills/security-audit/SKILL.md" ]; then
    git -C "$TOOLKIT_DIR" submodule update --init || echo "  [WARN] Could not initialize external/ submodules."
  fi
  for s in "$TOOLKIT_DIR"/skills/*/ "$TOOLKIT_DIR"/vendor/*/; do
    link_skill "$s"
  done
  link_skill "$TOOLKIT_DIR/external/cloudflare-security-audit/skills/security-audit"
fi

link_skill "$REPO_DIR/.agents/skills/contextreel-video"

# Register $SKILLS_DIR globally for Antigravity if not already configured.
if [ ! -f "$GEMINI_CONFIG_DIR/skills.json" ]; then
  cat > "$GEMINI_CONFIG_DIR/skills.json" <<JSON
{
  "entries": [
    {
      "path": "$SKILLS_DIR"
    }
  ]
}
JSON
fi

# 4. Install ContextReel dependencies, headless Chrome, and warm up Kokoro TTS cache.
pnpm --dir "$REPO_DIR" install --frozen-lockfile
if [ ! -f "$REPO_DIR/.env" ] && [ -f "$REPO_DIR/.env.example" ]; then
  cp "$REPO_DIR/.env.example" "$REPO_DIR/.env"
fi
if ! find "$HOME_DIR/.cache/hyperframes/chrome" -name "chrome-headless-shell" -type f 2>/dev/null | grep -q .; then
  pnpm --dir "$REPO_DIR" exec hyperframes browser ensure
fi
KOKORO_MODEL="$HOME_DIR/.cache/hyperframes/tts/models/kokoro-v1.0.onnx"
KOKORO_VOICES="$HOME_DIR/.cache/hyperframes/tts/voices/voices-v1.0.bin"
if [ ! -s "$KOKORO_MODEL" ] || [ ! -s "$KOKORO_VOICES" ]; then
  TMP_TXT="$(mktemp --suffix=.txt)"
  TMP_WAV="$(mktemp --suffix=.wav)"
  printf 'ContextReel listo.\n' > "$TMP_TXT"
  pnpm --dir "$REPO_DIR" exec hyperframes tts \
    --text-file "$TMP_TXT" \
    --voice ef_dora \
    --lang es \
    --speed 1.0 \
    --output "$TMP_WAV" \
    --json >/dev/null
  rm -f "$TMP_TXT" "$TMP_WAV"
fi

echo "env-setup completed successfully."
