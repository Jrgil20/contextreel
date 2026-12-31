import { readLimit } from "./http.js";

/** A job-wide limit was reached: never retry it or fall back to another engine. */
export class BudgetError extends Error {}

/**
 * Shared limits for one video: a single deadline plus character and byte allowances that every
 * pass and retry draws from. `outerSignal` lets the caller cancel the job. The first cause wins.
 * Call `dispose` when the job ends so its timer does not outlive it.
 */
export function createJobBudget(runtime, outerSignal) {
  const timeoutMs = readLimit(runtime, "CONTEXTREEL_JOB_TIMEOUT_MS", 3600000, 86400000);
  const limits = {
    paidChars: readLimit(runtime, "CONTEXTREEL_ELEVENLABS_MAX_CHARS", 12000, 1000000),
    localChars: readLimit(runtime, "CONTEXTREEL_LOCAL_TTS_MAX_CHARS", 48000, 1000000),
    clipBytes: readLimit(runtime, "CONTEXTREEL_AUDIO_CLIP_MAX_BYTES", 10485760, 52428800),
    audioBytes: readLimit(runtime, "CONTEXTREEL_AUDIO_MAX_BYTES", 104857600, 1073741824),
  };
  const controller = new AbortController();
  const { signal } = controller;
  const stop = (message) => {
    if (!signal.aborted) controller.abort(new BudgetError(message));
  };
  const onCancel = () => stop("El trabajo se canceló.");
  const timer = setTimeout(() => stop("Se agotó el tiempo máximo del trabajo."), timeoutMs);
  timer.unref?.();
  if (outerSignal?.aborted) onCancel();
  else outerSignal?.addEventListener("abort", onCancel, { once: true });
  return {
    ...limits,
    signal,
    failedProviders: new Set(),
    failure: () => (signal.aborted ? signal.reason : null),
    check() {
      signal.throwIfAborted();
    },
    /** Options for one subprocess: its own timeout plus the shared deadline. */
    limit: (operationMs) => ({ signal, timeoutMs: operationMs }),
    dispose() {
      clearTimeout(timer);
      outerSignal?.removeEventListener("abort", onCancel);
    },
  };
}
