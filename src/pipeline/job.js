import { readLimit } from "./http.js";

/** A job-wide limit was reached: never retry it or fall back to another engine. */
export class BudgetError extends Error {}

/**
 * Shared limits for one video: a single deadline plus character and byte allowances that every
 * pass and retry draws from. `outerSignal` lets the caller cancel the job.
 */
export function createJobBudget(runtime, outerSignal) {
  const timeoutMs = readLimit(runtime, "CONTEXTREEL_JOB_TIMEOUT_MS", 3600000, 86400000);
  const deadline = AbortSignal.timeout(timeoutMs);
  const signal = outerSignal ? AbortSignal.any([outerSignal, deadline]) : deadline;
  const failure = () => {
    if (!signal.aborted) return null;
    return new BudgetError(
      deadline.aborted ? "Se agotó el tiempo máximo del trabajo." : "El trabajo se canceló.",
    );
  };
  return {
    signal,
    paidChars: readLimit(runtime, "CONTEXTREEL_ELEVENLABS_MAX_CHARS", 12000, 1000000),
    localChars: readLimit(runtime, "CONTEXTREEL_LOCAL_TTS_MAX_CHARS", 48000, 1000000),
    clipBytes: readLimit(runtime, "CONTEXTREEL_AUDIO_CLIP_MAX_BYTES", 10485760, 52428800),
    audioBytes: readLimit(runtime, "CONTEXTREEL_AUDIO_MAX_BYTES", 104857600, 1073741824),
    failedProviders: new Set(),
    failure,
    check() {
      const error = failure();
      if (error) throw error;
    },
    /** Options for one subprocess: its own timeout plus the shared deadline. */
    limit: (operationMs) => ({ signal, timeoutMs: operationMs }),
  };
}
