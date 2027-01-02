# Reel «Tu IA tiene amnesia»

Reel vertical de 24 s (1080×1920, 30 fps) que presenta [dev-ai-toolkit](https://github.com/Jrgil20/dev-ai-toolkit).
Es una composición de HyperFrames hecha a mano: **no la genera `pnpm run create`** ni usa las plantillas de ContextReel.

- `reel.mp4`: copia comprimida del video final, guardada con Git LFS. Si al clonar ves un archivo de texto, ejecuta `git lfs pull`. `portada.jpg`: portada.
- `index.html`: la animación completa. La lista de 34 skills está fija en el archivo.
- `audio.py`: monta la voz y sintetiza la música y los efectos.
- `voz.txt` y `assets/voz.flac`: guion y voz generada con IA (Gemini, «puck»).

## Volver a generarlo

Desde esta carpeta, con Python, NumPy, FFmpeg y HyperFrames:

```bash
curl -L https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js -o assets/gsap.min.js
python3 audio.py
npx hyperframes render . -o reel.mp4 -f 30 -q delivery
```

GSAP no se incluye porque tiene su [propia licencia](https://gsap.com/standard-license).
Las fuentes Anton, Inter y JetBrains Mono usan la licencia OFL (`assets/licencias/`).

Revisión: `hyperframes lint` pasa sin errores. `hyperframes check` marca avisos de solape y de
texto de fondo que son intencionales (tarjetas en 3D, rótulos en contorno).
