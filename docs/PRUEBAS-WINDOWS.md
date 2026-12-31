# Pruebas pendientes en Windows

- **Estado:** pendiente. Nada de esta lista se ha ejecutado en Windows.
- **Para qué:** validar `X-5dac1dc8f8` (cierre de procesos) y `X-97d6cc2fc3` (carpeta privada de espeak-ng) antes de fusionar o publicar. Contexto en el [cierre de la remediación](audits/2026-12-31-cierre-remediacion.md).
- **Dónde:** PowerShell, en la raíz del repositorio. Las pruebas 1 a 7 son el mínimo; la 8 y la 9 son opcionales.

## Preparación

```powershell
git fetch origin
git switch fix/security-reconstruida
pnpm install --frozen-lockfile
pnpm run doctor
```

Esta función muestra los procesos que ContextReel pudo dejar abiertos. Pégala una vez en cada ventana:

```powershell
function Ver-Procesos {
  Get-CimInstance Win32_Process |
    Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -match 'hyperframes|chrome-headless-shell|ffmpeg|kokoro-batch' } |
    Select-Object ProcessId, ParentProcessId, Name, CommandLine | Format-List
}
```

`warmCheck.js` y su Chrome siguen abiertos unos 5 minutos después de cada revisión y se cierran solos: **no cuentan como fallo** durante ese tiempo. Un `hyperframes ... render`, un `ffmpeg` o un `kokoro-batch` abiertos tras cancelar sí lo son.

## Pruebas

| # | Prueba | Resultado esperado | Resultado |
| --- | --- | --- | --- |
| 1 | `pnpm test` | 0 fallos. Se omiten las de modo aislado y las de procesos POSIX. | Pendiente |
| 2 | `pnpm test:integration` | 1 aprobada. | Pendiente |
| 3 | `pnpm demo` | «Video listo.»; el MP4 se ve y se oye bien. | Pendiente |
| 4 | `pnpm demo --tts sapi` | Igual, con una voz de Windows. | Pendiente |
| 5 | Cancelar con Ctrl+C | Ver abajo. | Pendiente |
| 6 | Corte por tiempo | Ver abajo. | Pendiente |
| 7 | Cerrar el estudio con un video en curso | Ver abajo. | Pendiente |
| 8 | Carpeta privada de espeak-ng | Ver abajo. | Pendiente |
| 9 | Kokoro en una ruta larga | Ver abajo. | Pendiente |

### 5. Cancelar con Ctrl+C (`X-5dac1dc8f8`)

1. Ejecuta `node src/cli.js demo`.
2. Al ver `[ 70%] Renderizando MP4`, pulsa Ctrl+C.
3. Ejecuta `Ver-Procesos` a los 5 segundos y otra vez a los 7 minutos.

**Esperado:** vuelve el cursor, no queda ningún render ni FFmpeg y a los 7 minutos la lista está vacía.

### 6. Corte por tiempo (`X-5dac1dc8f8`)

Es la prueba que usa `taskkill`. Ajusta el valor para que el corte caiga durante el render.

```powershell
$env:CONTEXTREEL_JOB_TIMEOUT_MS = "30000"
node src/cli.js demo --tts silent
Remove-Item Env:CONTEXTREEL_JOB_TIMEOUT_MS
Ver-Procesos
```

**Esperado:** «Se agotó el tiempo máximo del trabajo.» y ningún render ni FFmpeg abierto.

### 7. Cerrar el estudio con un video en curso

1. Ejecuta `node src/cli.js serve`, abre http://127.0.0.1:4317 y crea un video.
2. Durante el render, pulsa Ctrl+C en la terminal y ejecuta `Ver-Procesos`.
3. Vuelve a abrir el estudio.

**Esperado:** no queda ningún render abierto y el video aparece como fallido por interrupción, no como «en curso».

### 8. Carpeta privada de espeak-ng (`X-97d6cc2fc3`)

Necesita Python con `kokoro-onnx` y `soundfile`. Solo usa una carpeta temporal.

```powershell
$base = Join-Path $env:TEMP ("cr-" + [guid]::NewGuid())
New-Item -ItemType Directory "$base\origen", "$base\bien", "$base\mal", "$base\ajena" | Out-Null
Set-Content "$base\origen\dato.txt" "x"
New-Item -ItemType Junction -Path "$base\mal\contextreel" -Target "$base\ajena" | Out-Null
$env:CR_BASE = $base
@'
import importlib.util, os
spec = importlib.util.spec_from_file_location("kb", "scripts/kokoro-batch.py")
kb = importlib.util.module_from_spec(spec)
spec.loader.exec_module(kb)
base = os.environ["CR_BASE"]
origen = os.path.join(base, "origen")
print("NORMAL:", os.listdir(kb.private_espeak_data(origen, os.path.join(base, "bien"))))
try:
    kb.private_espeak_data(origen, os.path.join(base, "mal"))
    print("FALLO: se acepto el enlace")
except SystemExit as error:
    print("RECHAZADO:", error)
'@ | python -
Get-ChildItem "$base\ajena"
```

**Esperado:** `NORMAL: ['dato.txt']`, después `RECHAZADO: ...` y la carpeta `ajena` vacía.

### 9. Kokoro en una ruta larga

La copia privada solo se usa si la ruta de los datos de espeak-ng tiene 200 caracteres o más. Compruébalo con:

```powershell
python -c "import espeakng_loader as e; print(len(e.get_data_path()))"
```

Con menos de 200, esta prueba no se activa; anótalo como «no aplica» o repítela con Python en un entorno virtual dentro de una carpeta larga y `CONTEXTREEL_PYTHON` apuntando a él.

**Esperado con 200 o más:** `node src/cli.js demo --tts kokoro` termina con voz y existe `%LOCALAPPDATA%\contextreel\espeak\espeak-ng-data`.

## Si algo falla

Anota el número de prueba, la salida completa, `Ver-Procesos`, `node --version` y la versión de Windows. Antes de compartirlo, revisa que no incluya claves.

## Hecho en Linux

El 2026-12-31 se comprobaron en Linux la suite completa, la integración, la creación con Kokoro, el corte por tiempo durante el render, el cierre del estudio con un video en curso, el rechazo de enlaces en la carpeta de espeak-ng y la cancelación del modo aislado. Eso no sustituye a esta lista: Windows cierra los procesos y protege las carpetas de otra forma.
