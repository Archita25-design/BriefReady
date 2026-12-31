import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, Loader2, Shield, ShieldCheck, Sparkles, X } from "lucide-react";
import { checkScopeGuard } from "../api/client.js";
import {
  buildApprovedItemLabel,
  buildSampleScopeResult,
  clearScopeResultsOnEdit,
  findConflictingChoiceDeliverable,
  getInitialProposedLabel,
  isQuestionQuote,
  SAMPLE_FOLLOWUP_TEXT,
} from "../utils/scopeGuardHelpers.js";
import StatusBadge from "./StatusBadge.jsx";

export { SAMPLE_FOLLOWUP_TEXT };

const MAX_FOLLOWUP_CHARS = 2500;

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
  deliverables = [],
  scopeState,
  onUpdateScopeState,
  onApproveFinding,
}) {
  const [loading, setLoading] = useState(false);
  const [slowStart, setSlowStart] = useState(false);
  const [error, setError] = useState(null);
  const [draftLabels, setDraftLabels] = useState({});
  const [tbcFlags, setTbcFlags] = useState({});
  const [labelErrors, setLabelErrors] = useState({});

  const inFlightRef = useRef(false);
  const abortRef = useRef(null);

  const followupText = typeof scopeState?.followupText === "string" ? scopeState.followupText : "";
  const sgResult = scopeState?.result || null;
  const decisions = scopeState?.decisions || {}; // findingId -> "approved" | "ignored"

  // Reset per-finding editable inputs whenever a fresh Scope Guard result arrives
  useEffect(() => {
    if (!sgResult?.findings) {
      setDraftLabels({});
      setTbcFlags({});
      setLabelErrors({});
      return;
    }
    const nextLabels = {};
    const nextTbc = {};
    sgResult.findings.forEach((f) => {
      nextLabels[f.id] = getInitialProposedLabel(f);
      nextTbc[f.id] = Boolean(f.is_question || isQuestionQuote(f.followup_quote));
    });
    setDraftLabels(nextLabels);
    setTbcFlags(nextTbc);
    setLabelErrors({});
  }, [sgResult]);

  // Clean up any in-flight request on unmount
  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const segments = useMemo(
    () =>
      sgResult ? highlightFollowup(sgResult.followup_text || "", sgResult.findings || []) : [],
    [sgResult]
  );

  const isOverLimit = followupText.length > MAX_FOLLOWUP_CHARS;

  const handleFollowupChange = (e) => {
    const val = e.target.value;
    // Cancel any in-flight check so stale responses never overwrite new text
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      inFlightRef.current = false;
      setLoading(false);
      setSlowStart(false);
    }
    setError(null);
    // Always clear previous results and decisions so old and new data are never mixed
    onUpdateScopeState(() => clearScopeResultsOnEdit(val));
  };

  const handleCheck = async (e) => {
    e.preventDefault();
    if (inFlightRef.current || loading || isOverLimit) return;
    inFlightRef.current = true;
    setLoading(true);
    setSlowStart(false);
    setError(null);

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const submittedText = followupText;
    try {
      const data = await checkScopeGuard(submittedText, agreedItems, {
        signal: controller.signal,
        onSlowStart: () => setSlowStart(true),
      });
      if (controller.signal.aborted) return;
      onUpdateScopeState({
        followupText: submittedText,
        result: data,
        decisions: {},
      });
    } catch (err) {
      if (err.name === "AbortError") return;
      setError({
        message: err.message || "Could not check this follow-up message.",
        canUseSample: Boolean(err.canUseSample),
      });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        inFlightRef.current = false;
        setLoading(false);
        setSlowStart(false);
      }
    }
  };

  const handleTrySample = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      inFlightRef.current = false;
      setLoading(false);
      setSlowStart(false);
    }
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
      const initialLabel = getInitialProposedLabel(finding);
      const editedLabel = (draftLabels[finding.id] ?? initialLabel).trim();
      if (!editedLabel) {
        setLabelErrors((prev) => ({
          ...prev,
          [finding.id]: "Please enter a short label before approving.",
        }));
        return;
      }
      setLabelErrors((prev) => ({ ...prev, [finding.id]: "" }));
      const markAsTbc = Boolean(tbcFlags[finding.id]);
      const conflictingChoice = findConflictingChoiceDeliverable(finding, deliverables);
      if (conflictingChoice && markAsTbc) {
        setLabelErrors((prev) => ({
          ...prev,
          [finding.id]: `An unconfirmed question cannot overwrite "${conflictingChoice.title}". Keep the brief unchanged, or untick "(to be confirmed)" only if the client confirmed switching.`,
        }));
        return;
      }
      const wasEdited = editedLabel !== initialLabel.trim();
      const finalLabel = buildApprovedItemLabel({ finding, editedLabel, markAsTbc });
      const approveResult = onApproveFinding(finding, { finalLabel, markAsTbc, wasEdited });
      if (approveResult?.blocked) {
        setLabelErrors((prev) => ({
          ...prev,
          [finding.id]: approveResult.warning || "Blocked because it conflicts with a confirmed choice.",
        }));
        return;
      }
    }

    onUpdateScopeState((prev) => ({
      ...prev,
      decisions: {
        ...(prev?.decisions || {}),
        [finding.id]:
          action === "approved"
            ? {
                status: "approved",
                wasEdited:
                  (draftLabels[finding.id] ?? getInitialProposedLabel(finding)).trim() !==
                  getInitialProposedLabel(finding).trim(),
              }
            : action,
      },
    }));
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
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 text-sm font-medium text-stone-800 transition hover:bg-stone-100"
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
            onChange={handleFollowupChange}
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
                  const isQ = Boolean(f.is_question || isQuestionQuote(f.followup_quote));
                  const conflictingChoice = findConflictingChoiceDeliverable(f, deliverables);
                  const blockedByTbcConflict = Boolean(conflictingChoice && tbcFlags[f.id]);
                  const editableValue =
                    draftLabels[f.id] !== undefined
                      ? draftLabels[f.id]
                      : getInitialProposedLabel(f);

                  return (
                    <div
                      key={f.id}
                      className="rounded-xl border border-stone-200 bg-[#fcfbf9] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {findingBadge(f.classification)}
                          {isQ && f.classification !== "already_agreed" && (
                            <StatusBadge variant="unclear">Question — not confirmed</StatusBadge>
                          )}
                        </div>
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

                      <p className="mt-1.5 text-xs text-stone-600">
                        <strong className="font-semibold text-stone-700">Why flagged:</strong>{" "}
                        {f.summary}
                      </p>

                      {f.classification === "already_agreed" ? (
                        <p className="mt-3 text-xs font-medium text-emerald-800">
                          No brief change needed
                        </p>
                      ) : decision === "approved" || decision?.status === "approved" ? (
                        <div className="mt-3">
                          {decision?.wasEdited ? (
                            <StatusBadge variant="user">
                              Approved &amp; applied (Entered by you)
                            </StatusBadge>
                          ) : (
                            <StatusBadge variant="scope_change">
                              Approved &amp; updated from follow-up
                            </StatusBadge>
                          )}
                        </div>
                      ) : decision === "ignored" ? (
                        <div className="mt-3">
                          <StatusBadge variant="open">Ignored — brief unchanged</StatusBadge>
                        </div>
                      ) : (
                        <div className="mt-3 space-y-2.5 rounded-lg border border-stone-200 bg-white p-3">
                          <div>
                            <label
                              htmlFor={`sg-label-${f.id}`}
                              className="block text-xs font-semibold text-stone-800"
                            >
                              {f.classification === "contradiction"
                                ? "Short brief update / change (editable before approving)"
                                : "Short deliverable label (editable before approving)"}
                            </label>
                            <input
                              id={`sg-label-${f.id}`}
                              type="text"
                              value={editableValue}
                              onChange={(e) => {
                                setDraftLabels((prev) => ({ ...prev, [f.id]: e.target.value }));
                                if (labelErrors[f.id]) {
                                  setLabelErrors((prev) => ({ ...prev, [f.id]: "" }));
                                }
                              }}
                              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                            />
                            {labelErrors[f.id] && (
                              <p role="alert" className="mt-1 text-xs font-medium text-rose-700">
                                {labelErrors[f.id]}
                              </p>
                            )}
                          </div>

                          {isQ && (
                            <label className="flex items-start gap-2 text-xs text-amber-950">
                              <input
                                type="checkbox"
                                checked={Boolean(tbcFlags[f.id])}
                                onChange={(e) =>
                                  setTbcFlags((prev) => ({ ...prev, [f.id]: e.target.checked }))
                                }
                                className="mt-0.5 h-3.5 w-3.5 rounded border-amber-400 accent-amber-700"
                              />
                              <span>
                                Keep worded as <strong>(to be confirmed)</strong> because the client
                                asked a question rather than confirming it.
                              </span>
                            </label>
                          )}

                          {conflictingChoice && (
                            <div
                              role="status"
                              className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs text-amber-950"
                            >
                              <strong className="font-semibold">Conflicts with existing choice:</strong>{" "}
                              &ldquo;{conflictingChoice.client_choice_label || conflictingChoice.title}&rdquo;.{" "}
                              {blockedByTbcConflict
                                ? "An unconfirmed question will not overwrite a confirmed choice."
                                : "Approving will replace the existing item and keep its history (never both)."}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={blockedByTbcConflict}
                              onClick={() => handleDecide(f, "approved")}
                              className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-3 py-1 text-xs font-semibold text-white hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              {conflictingChoice || f.classification === "contradiction"
                                ? "Approve & replace in brief"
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
                          </div>
                        </div>
                      )}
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
