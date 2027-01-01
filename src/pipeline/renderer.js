/**
 * Chooses who draws the video. HyperFrames is the default; the local browser is the backup.
 *   auto         HyperFrames, and the browser when HyperFrames is missing or fails
 *   hyperframes  only HyperFrames
 *   browser      the browser renders; HyperFrames still checks the composition when it is installed
 */
import { checkWithBrowser, renderWithBrowser, requireBrowserRenderer } from "./browser-render.js";
import { renderComposition, requireHyperframes, runCheck } from "./hyperframes.js";

export const RENDERER_LABELS = { hyperframes: "HyperFrames", browser: "navegador local" };

const ENGINES = {
  check: { hyperframes: runCheck, browser: checkWithBrowser },
  render: { hyperframes: renderComposition, browser: renderWithBrowser },
};

const canUseBrowser = ({ tools }) => Boolean(tools.chromePath && tools.gsapPath);

/** Stop before paying for a script or a voice when nothing could draw the video. */
export function requireRenderer(runtime) {
  const preference = runtime.rendererPreference || "auto";
  if (preference === "browser") requireBrowserRenderer(runtime);
  else if (preference === "hyperframes" || !canUseBrowser(runtime)) requireHyperframes(runtime);
}

async function run(task, runtime, args, options, { onWarning = () => {}, engines = ENGINES[task] }) {
  const preference = runtime.rendererPreference || "auto";
  const launch = async (renderer) => ({ ...(await engines[renderer](runtime, ...args, options)), renderer });
  const backup = canUseBrowser(runtime) && preference !== "hyperframes";
  if (task === "render" && preference === "browser") return launch("browser");
  // Forcing the browser does not give up the full quality control when it is available.
  if (!backup) return launch("hyperframes");
  const note = task === "check" ? " Se usa el control de calidad básico: no mide contraste, tiempo de lectura ni márgenes." : " Se usa el render de respaldo con el navegador local.";
  const fallBack = async (fallbackReason) => {
    onWarning(`${fallbackReason}${note}`);
    return { ...(await launch("browser")), fallbackReason };
  };
  if (!runtime.tools.hyperframesCli) return fallBack("HyperFrames no está instalado.");
  try {
    return await launch("hyperframes");
  } catch (error) {
    options.signal?.throwIfAborted();
    return fallBack(String(error.message || error).slice(0, 300));
  }
}

/** A composition that HyperFrames rejects is a result, not a failure: it never reaches the backup. */
export const checkVideo = (runtime, compositionDir, options, hooks = {}) => run("check", runtime, [compositionDir], options, hooks);
export const renderVideo = (runtime, compositionDir, outputFile, options, hooks = {}) => run("render", runtime, [compositionDir, outputFile], options, hooks);
