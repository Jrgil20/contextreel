# Reel de ContextReel

«Yo también hice mi generador de videos»: la historia del proyecto en 28 s. Hecho con el tema `brutalist-signal`. Desde la raíz del repositorio:

```bash
# con la voz local
pnpm run create examples/reel-contextreel/brief.json --script examples/reel-contextreel/guion.json

# con la voz incluida
pnpm run create examples/reel-contextreel/brief.json --script examples/reel-contextreel/guion.json --voice-dir examples/reel-contextreel/voz
```

`voz/` contiene una locución generada con IA (Gemini, voz «puck»), cortada por escena. Sirve de ejemplo de `--voice-dir`.
