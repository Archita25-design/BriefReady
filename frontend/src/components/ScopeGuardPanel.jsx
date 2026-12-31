import React, { useMemo, useRef, useState } from "react";
import { AlertCircle, Check, Loader2, Shield, ShieldCheck, Sparkles, X } from "lucide-react";
import { checkScopeGuard } from "../api/client.js";
import StatusBadge from "./StatusBadge.jsx";

const MAX_FOLLOWUP_CHARS = 2500;

export const SAMPLE_FOLLOWUP_TEXT =
  "Customers order cakes, right? Can we also pay online? I won't send photos.";

function makeSpan(text, quote) {
  const start = text.indexOf(quote);
  if (start === -1) return [];
  return [{ start, end: start + quote.length, text: quote }];
}

function buildSampleScopeResult(agreedItems) {
  const core = agreedItems.find((i) => i.id === "core_features" || i.category === "core_features");
  const content = agreedItems.find((i) => i.id === "content_media" || i.category === "content_media");

  return {
    is_sample: true,
    followup_text: SAMPLE_FOLLOWUP_TEXT,
    model: "cached-sample",
    warnings: [
      "This is a cached Scope Guard sample for the example bakery follow-up message — not a live AI call.",
    ],
    rejected: [],
    findings: [
      {
        id: "sg-sample-1",
        classification: core ? "already_agreed" : "new_work",
        classification_label: core ? "Already agreed" : "New work",
        followup_quote: "Customers order cakes, right?",
        followup_spans: makeSpan(SAMPLE_FOLLOWUP_TEXT, "Customers order cakes, right?"),
        matched_agreed_id: core ? core.id : null,
        matched_agreed_label: core ? core.label : null,
        matched_agreed_text: core ? core.text : null,
        matched_agreed_origin: core ? core.origin : null,
        category: "core_features",
        category_label: "Core Features & Ordering",
        owner: "Both",
        summary: core
          ? "Confirms the agreed cake ordering requirement already in the brief."
          : "No agreed ordering requirement found in the current brief.",
        evidence_verified: Boolean(core),
      },
      {
        id: "sg-sample-2",
        classification: "new_work",
        classification_label: "New work",
        followup_quote: "Can we also pay online?",
        followup_spans: makeSpan(SAMPLE_FOLLOWUP_TEXT, "Can we also pay online?"),
        matched_agreed_id: null,
        matched_agreed_label: null,
        matched_agreed_text: null,
        matched_agreed_origin: null,
        category: "payment",
        category_label: "Payments & Checkout",
        owner: "Client",
        summary: "Adds an online payment request not currently agreed in the brief.",
        evidence_verified: true,
      },
      {
        id: "sg-sample-3",
        classification: content ? "contradiction" : "new_work",
        classification_label: content ? "Contradiction" : "New work",
        followup_quote: "I won't send photos.",
        followup_spans: makeSpan(SAMPLE_FOLLOWUP_TEXT, "I won't send photos."),
        matched_agreed_id: content ? content.id : null,
        matched_agreed_label: content ? content.label : null,
        matched_agreed_text: content ? content.text : null,
        matched_agreed_origin: content ? content.origin : null,
        category: "content_media",
        category_label: "Content, Copy & Photos",
        owner: "Client",
        summary: content
          ? "Reverses the earlier agreement that the client would send photos."
          : "States the client will not provide photos; clarify who supplies images.",
        evidence_verified: Boolean(content),
      },
    ],
  };
}

function findingBadge(cls) {
  if (cls === "already_agreed") return <StatusBadge variant="confirmed">Already agreed</StatusBadge>;
  if (cls === "contradiction") return <StatusBadge variant="rejected">Contradiction</StatusBadge>;
  return <StatusBadge variant="missing">New work</StatusBadge>;
}

function highlightFollowup(text, findings) {
  const ranges = [];
  findings.forEach((f) => {
    (f.followup_spans || []).forEach((sp) => {
      if (sp.start >= 0 && sp.end <= text.length && sp.end > sp.start) {
        ranges.push({ start: sp.start, end: sp.end, cls: f.classification, id: f.id });
      }
    });
  });
  ranges.sort((a, b) => a.start - b.start || b.end - a.end);

  const selected = [];
  let cursor = 0;
  for (const r of ranges) {
    if (r.start >= cursor) {
      selected.push(r);
      cursor = r.end;
    }
  }

  const out = [];
  let pos = 0;
  selected.forEach((r, idx) => {
    if (r.start > pos) {
      out.push({ type: "text", key: `t-${idx}`, content: text.slice(pos, r.start) });
    }
    out.push({
      type: "mark",
      key: `m-${idx}-${r.id}`,
      content: text.slice(r.start, r.end),
      cls: r.cls,
    });
    pos = r.end;
  });
  if (pos < text.length) {
    out.push({ type: "text", key: "t-end", content: text.slice(pos) });
  }
  return out;
}

const HIGHLIGHT_CLS = {
  already_agreed: "bg-emerald-100 text-emerald-950 border-b-2 border-emerald-600 rounded px-0.5",
  new_work: "bg-indigo-100 text-indigo-950 border-b-2 border-indigo-600 rounded px-0.5",
  contradiction: "bg-rose-100 text-rose-950 border-b-2 border-rose-600 rounded px-0.5",
};

export default function ScopeGuardPanel({
  agreedItems,
  scopeState,
  onUpdateScopeState,
  onApproveFinding,
}) {
  const [loading, setLoading] = useState(false);
  const [slowStart, setSlowStart] = useState(false);
  const [error, setError] = useState(null);
  const inFlightRef = useRef(false);

  const followupText = scopeState?.followupText || "";
  const sgResult = scopeState?.result || null;
  const decisions = scopeState?.decisions || {}; // findingId -> "approved" | "ignored"

  const segments = useMemo(
    () =>
      sgResult ? highlightFollowup(sgResult.followup_text || "", sgResult.findings || []) : [],
    [sgResult]
  );

  const isOverLimit = followupText.length > MAX_FOLLOWUP_CHARS;

  const handleCheck = async (e) => {
    e.preventDefault();
    if (inFlightRef.current || loading || isOverLimit) return;
    inFlightRef.current = true;
    setLoading(true);
    setSlowStart(false);
    setError(null);

    try {
      const data = await checkScopeGuard(followupText, agreedItems, {
        onSlowStart: () => setSlowStart(true),
      });
      onUpdateScopeState({
        followupText,
        result: data,
        decisions: {},
      });
    } catch (err) {
      setError({
        message: err.message || "Could not check this follow-up message.",
        canUseSample: Boolean(err.canUseSample),
      });
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setSlowStart(false);
    }
  };

  const handleTrySample = () => {
    setError(null);
    onUpdateScopeState({
      followupText: SAMPLE_FOLLOWUP_TEXT,
      result: buildSampleScopeResult(agreedItems),
      decisions: {},
    });
  };

  const handleDecide = (finding, action) => {
    if (decisions[finding.id]) return;
    if (action === "approved") {
      onApproveFinding(finding);
    }
    onUpdateScopeState({
      ...scopeState,
      decisions: {
        ...decisions,
        [finding.id]: action,
      },
    });
  };

  return (
    <section
      aria-labelledby="scope-guard-heading"
      className="rounded-2xl border border-[#e6e2d8] bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="scope-guard-heading"
            className="font-serif text-xl font-semibold tracking-tight text-stone-900"
          >
            6. Scope Guard
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Paste a later client message to compare it against the agreed brief.{" "}
            <strong className="font-semibold text-stone-800">
              Nothing in your brief changes unless you click Approve.
            </strong>
          </p>
        </div>

        <button
          type="button"
          onClick={handleTrySample}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 text-sm font-medium text-stone-800 transition hover:bg-stone-100 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4 text-teal-700" aria-hidden="true" />
          Try sample follow-up
        </button>
      </div>

      <div
        role="note"
        className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950"
      >
        <Shield className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
        <p>
          Follow-up messages are sent to Gemini API for comparison. Remove names, phone numbers,
          and other personal details before pasting.
        </p>
      </div>

      <form onSubmit={handleCheck} className="mt-4 space-y-3">
        <div>
          <label htmlFor="scope-followup-input" className="sr-only">
            Later client message
          </label>
          <textarea
            id="scope-followup-input"
            rows={3}
            value={followupText}
            disabled={loading}
            onChange={(e) => {
              const val = e.target.value;
              setError(null);
              const keepResult =
                sgResult && !(sgResult.is_sample && val.trim() !== SAMPLE_FOLLOWUP_TEXT.trim())
                  ? sgResult
                  : null;
              onUpdateScopeState({
                followupText: val,
                result: keepResult,
                decisions: keepResult ? decisions : {},
              });
            }}
            placeholder="Example: Customers order cakes, right? Can we also pay online? I won't send photos."
            className={`w-full resize-y rounded-xl border bg-[#fcfbf9] px-4 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 ${
              isOverLimit ? "border-rose-400" : "border-stone-300"
            }`}
          />
          <p className="mt-1 text-xs text-stone-500">
            Comparing against {agreedItems.length} agreed brief item(s) · {followupText.length} /{" "}
            {MAX_FOLLOWUP_CHARS} characters
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={loading || isOverLimit}
            className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Checking message…
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Check against brief
              </>
            )}
          </button>

          {loading && slowStart && (
            <span role="status" className="text-xs font-medium text-sky-900">
              Starting server, please wait…
            </span>
          )}
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-950"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
          <div className="space-y-2">
            <p className="font-medium">{error.message}</p>
            {error.canUseSample && (
              <button
                type="button"
                onClick={handleTrySample}
                className="rounded-lg border border-sky-300 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-900 hover:bg-sky-100"
              >
                Open cached Scope Guard example
              </button>
            )}
          </div>
        </div>
      )}

      {sgResult && (
        <div className="mt-5 space-y-4">
          {sgResult.is_sample && <StatusBadge variant="sample">Sample result</StatusBadge>}

          {sgResult.warnings?.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
              {sgResult.warnings.map((w, i) => (
                <p key={i}>{w}</p>
              ))}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-stone-200 bg-[#fcfbf9] p-4">
              <h3 className="text-sm font-semibold text-stone-900">
                Follow-up message {sgResult.is_sample ? "(cached bakery example)" : ""}
              </h3>
              <p className="mt-2 whitespace-pre-wrap break-words text-[15px] leading-7 text-stone-900">
                {segments.map((seg) =>
                  seg.type === "text" ? (
                    <React.Fragment key={seg.key}>{seg.content}</React.Fragment>
                  ) : (
                    <mark
                      key={seg.key}
                      className={HIGHLIGHT_CLS[seg.cls] || "rounded bg-stone-100 px-0.5"}
                    >
                      {seg.content}
                    </mark>
                  )
                )}
              </p>
            </div>

            <div className="space-y-2.5">
              {(sgResult.findings || []).length === 0 ? (
                <p className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-600">
                  No verified scope items were found in this message.
                </p>
              ) : (
                sgResult.findings.map((f) => {
                  const decision = decisions[f.id] || null;
                  return (
                    <div
                      key={f.id}
                      className="rounded-xl border border-stone-200 bg-[#fcfbf9] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {findingBadge(f.classification)}
                        <span className="text-xs text-stone-600">
                          {f.category_label} · Owner: {f.owner}
                        </span>
                      </div>

                      <p className="mt-2 text-xs text-stone-700">
                        <strong className="font-semibold text-stone-900">Client wrote:</strong>{" "}
                        &ldquo;{f.followup_quote}&rdquo;
                      </p>

                      {f.matched_agreed_text && (
                        <p className="mt-1 text-xs text-stone-700">
                          <strong className="font-semibold text-stone-900">
                            Agreed brief item ({f.matched_agreed_label}):
                          </strong>{" "}
                          {f.matched_agreed_text}
                        </p>
                      )}

                      <p className="mt-1.5 text-sm text-stone-900">{f.summary}</p>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {f.classification === "already_agreed" ? (
                          <span className="text-xs font-medium text-emerald-800">
                            No brief change needed
                          </span>
                        ) : decision === "approved" ? (
                          <StatusBadge variant="user">
                            Approved &amp; applied (Entered by you)
                          </StatusBadge>
                        ) : decision === "ignored" ? (
                          <StatusBadge variant="open">Ignored — brief unchanged</StatusBadge>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDecide(f, "approved")}
                              className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-3 py-1 text-xs font-semibold text-white hover:bg-stone-800"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              {f.classification === "contradiction"
                                ? "Approve change to brief"
                                : "Approve & add to brief"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDecide(f, "ignored")}
                              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                              Keep brief unchanged
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
