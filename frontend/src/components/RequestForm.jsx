import React, { useState } from "react";
import { AlertCircle, Loader2, Shield, Sparkles, Trash2 } from "lucide-react";

const MAX_CHARS = 5000;

export default function RequestForm({
  text,
  onTextChange,
  onAnalyze,
  onTrySample,
  onStartOver,
  loading,
  slowStart,
  error,
  onOpenCachedSample,
  hasSavedData,
  serverState,
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  const charCount = text.length;
  const isOverLimit = charCount > MAX_CHARS;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (loading) return;
    onAnalyze();
  };

  return (
    <section
      aria-labelledby="request-heading"
      className="rounded-2xl border border-[#e6e2d8] bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="request-heading"
            className="font-serif text-xl font-semibold tracking-tight text-stone-900"
          >
            1. Paste the client&apos;s project request
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            BriefReady separates exact client quotes from vague wording and missing decisions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onTrySample}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 text-sm font-medium text-stone-800 transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4 text-teal-700" aria-hidden="true" />
            Try sample
          </button>

          {hasSavedData && !confirmReset && (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-sm font-medium text-rose-800 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Start over / delete all
            </button>
          )}

          {confirmReset && (
            <div className="inline-flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs text-rose-900">
              <span>Delete saved brief?</span>
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  onStartOver();
                }}
                className="rounded bg-rose-700 px-2 py-0.5 font-semibold text-white hover:bg-rose-800"
              >
                Yes, delete all
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded border border-rose-300 bg-white px-2 py-0.5 font-medium text-rose-900 hover:bg-rose-100"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Privacy & AI disclosure */}
      <div
        role="note"
        className="mt-4 flex flex-col gap-1.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950 sm:flex-row sm:items-start sm:gap-2.5"
      >
        <Shield className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
        <p className="leading-relaxed">
          <strong className="font-semibold">Privacy &amp; AI notice:</strong> Text you analyse is
          sent to an AI service (Google Gemini API, free tier) via the BriefReady server.{" "}
          <strong className="font-semibold">
            Please remove names, phone numbers, emails, addresses, and other personal details before
            pasting.
          </strong>{" "}
          Your workspace is stored only in your browser&apos;s localStorage — BriefReady does not log
          or store pasted text on its server.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <div>
          <label htmlFor="client-request-input" className="sr-only">
            Client project request text
          </label>
          <textarea
            id="client-request-input"
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            rows={5}
            maxLength={MAX_CHARS + 500}
            disabled={loading}
            placeholder="Example: Need a modern website for my bakery, quickly. Customers should be able to order cakes. I'll send photos."
            aria-describedby="char-count-help"
            className={`w-full resize-y rounded-xl border bg-[#fcfbf9] px-4 py-3 text-sm leading-relaxed text-stone-900 placeholder:text-stone-400 transition focus:bg-white disabled:opacity-60 ${
              isOverLimit ? "border-rose-400" : "border-stone-300"
            }`}
          />
          <div
            id="char-count-help"
            className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <span className={isOverLimit ? "font-medium text-rose-700" : "text-stone-500"}>
              {charCount.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters
              {isOverLimit ? " — over limit, please shorten before analysing" : ""}
            </span>
            {serverState === "waking" && !loading && (
              <span className="text-sky-800">Starting server, please wait…</span>
            )}
            {serverState === "ready" && (
              <span className="text-emerald-800">Server connected</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={loading || isOverLimit}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Analysing request…
              </>
            ) : (
              "Analyse request"
            )}
          </button>

          {loading && slowStart && (
            <span
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-900"
            >
              <Loader2 className="h-4 w-4 animate-spin text-sky-700" aria-hidden="true" />
              Starting server, please wait…
            </span>
          )}
        </div>
      </form>

      {error && (
        <div
          role="alert"
          aria-live="assertive"
          className="mt-4 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
            <div className="space-y-2">
              <p className="font-medium">{error.message}</p>
              {error.canUseSample && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenCachedSample}
                    className="rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 transition hover:bg-sky-100"
                  >
                    Open cached sample result (uses the bakery example)
                  </button>
                  <span className="text-xs text-rose-800">
                    The sample is never shown beside your own pasted text.
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
