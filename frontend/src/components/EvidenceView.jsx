import React, { useMemo, useState } from "react";
import { Plus, ShieldAlert } from "lucide-react";
import StatusBadge from "./StatusBadge.jsx";

/**
 * Splits originalText into safe plain-text and <mark> JSX fragments.
 * Never uses dangerouslySetInnerHTML.
 */
function buildHighlightedSegments(originalText, items, activeItemId) {
  const ranges = [];
  items.forEach((item) => {
    (item.spans || []).forEach((sp) => {
      if (
        typeof sp.start === "number" &&
        typeof sp.end === "number" &&
        sp.start >= 0 &&
        sp.end <= originalText.length &&
        sp.end > sp.start
      ) {
        ranges.push({
          start: sp.start,
          end: sp.end,
          status: item.status,
          itemId: item.id,
          isActive: item.id === activeItemId,
        });
      }
    });
  });

  // Sort: active ranges first, then earliest start, then longest span
  ranges.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
    return b.end - a.end;
  });

  // Greedy non-overlapping merge so every character renders once
  const selected = [];
  let cursor = 0;
  for (const r of ranges) {
    if (r.start >= cursor) {
      selected.push(r);
      cursor = r.end;
    } else if (r.isActive && selected.length > 0) {
      // Allow an active selection to take priority if it starts inside the previous non-active range
      const prev = selected[selected.length - 1];
      if (!prev.isActive && r.start < prev.end) {
        selected.pop();
        selected.push(r);
        cursor = r.end;
      }
    }
  }

  const segments = [];
  let pos = 0;
  selected.forEach((r, idx) => {
    if (r.start > pos) {
      segments.push({ type: "text", key: `t-${idx}`, content: originalText.slice(pos, r.start) });
    }
    segments.push({
      type: "mark",
      key: `m-${idx}-${r.itemId}`,
      content: originalText.slice(r.start, r.end),
      status: r.status,
      itemId: r.itemId,
      isActive: r.isActive,
    });
    pos = r.end;
  });
  if (pos < originalText.length) {
    segments.push({ type: "text", key: "t-end", content: originalText.slice(pos) });
  }
  return segments;
}

export default function EvidenceView({
  result,
  addedSuggestionIds,
  onAddSuggestion,
}) {
  const [activeTab, setActiveTab] = useState("confirmed");
  const [activeItemId, setActiveItemId] = useState(null);

  const allQuoteItems = useMemo(
    () => [...(result.confirmed || []), ...(result.unclear || [])],
    [result.confirmed, result.unclear]
  );

  const segments = useMemo(
    () => buildHighlightedSegments(result.original_text || "", allQuoteItems, activeItemId),
    [result.original_text, allQuoteItems, activeItemId]
  );

  const handleSelectMark = (itemId, status) => {
    setActiveItemId(itemId);
    setActiveTab(status);
  };

  const tabs = [
    { id: "confirmed", label: "Confirmed", count: result.confirmed.length },
    { id: "unclear", label: "Unclear", count: result.unclear.length },
    { id: "missing", label: "Missing", count: result.missing.length },
  ];

  return (
    <section
      aria-labelledby="evidence-heading"
      className="rounded-2xl border border-[#e6e2d8] bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="evidence-heading"
            className="font-serif text-xl font-semibold tracking-tight text-stone-900"
          >
            2. Evidence Review
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Every Confirmed item is backed by an exact quote checked in code. Select any item to
            highlight it in the original message.
          </p>
        </div>
        {result.is_sample && <StatusBadge variant="sample">Sample result</StatusBadge>}
      </div>

      {result.warnings?.length > 0 && (
        <div
          role="status"
          className="mt-4 space-y-1 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950"
        >
          {result.warnings.map((w, idx) => (
            <p key={idx}>{w}</p>
          ))}
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {/* Left: Original request with quote highlighting */}
        <div className="flex flex-col rounded-xl border border-stone-200 bg-[#fcfbf9] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-2.5">
            <h3 className="text-sm font-semibold text-stone-900">
              Original request {result.is_sample ? "(cached bakery example)" : ""}
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-700">
              <span className="inline-flex items-center gap-1">
                <span className="mark-confirmed px-1.5 py-0.5 text-[11px] font-medium">
                  Confirmed
                </span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="mark-unclear px-1.5 py-0.5 text-[11px] font-medium">
                  Unclear
                </span>
              </span>
            </div>
          </div>

          <div
            className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-7 text-stone-900"
            aria-label="Original client request with highlighted quotes"
          >
            {segments.map((seg) =>
              seg.type === "text" ? (
                <React.Fragment key={seg.key}>{seg.content}</React.Fragment>
              ) : (
                <button
                  key={seg.key}
                  type="button"
                  onClick={() => handleSelectMark(seg.itemId, seg.status)}
                  title={`${seg.status === "confirmed" ? "Confirmed quote" : "Unclear quote"} — click to inspect`}
                  className={`inline cursor-pointer text-left transition ${
                    seg.status === "confirmed" ? "mark-confirmed" : "mark-unclear"
                  } ${seg.isActive ? "mark-active" : ""}`}
                >
                  {seg.content}
                </button>
              )
            )}
          </div>

          {result.rejected_quotes?.length > 0 && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50/70 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-900">
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Rejected by Evidence Gate ({result.rejected_quotes.length})</span>
              </div>
              <p className="mt-1 text-xs text-rose-800">
                These AI quotes were not found verbatim in your message and were excluded from
                Confirmed items.
              </p>
              <ul className="mt-2 space-y-1.5">
                {result.rejected_quotes.map((rj, idx) => (
                  <li
                    key={idx}
                    className="rounded border border-rose-200 bg-white px-2.5 py-1.5 text-xs text-stone-800"
                  >
                    <span className="font-medium text-rose-900">&ldquo;{rj.quote}&rdquo;</span>
                    <span className="block text-stone-600">{rj.interpretation}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Right: Confirmed / Unclear / Missing */}
        <div className="flex flex-col">
          <div
            role="tablist"
            aria-label="Requirement status categories"
            className="flex flex-wrap gap-2 border-b border-stone-200 pb-3"
          >
            {tabs.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                    isSelected
                      ? "border-stone-900 bg-stone-900 text-white"
                      : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-xs font-semibold ${
                      isSelected ? "bg-white/20 text-white" : "bg-stone-100 text-stone-700"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div role="tabpanel" className="mt-3 max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
            {activeTab === "confirmed" &&
              (result.confirmed.length === 0 ? (
                <p className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-600">
                  No quotes passed the Evidence Gate as Confirmed yet. Review the Unclear and
                  Missing tabs to clarify open points.
                </p>
              ) : (
                result.confirmed.map((item) => {
                  const active = activeItemId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveItemId(active ? null : item.id)}
                      className={`w-full rounded-xl border p-3.5 text-left transition ${
                        active
                          ? "border-teal-700 bg-emerald-50/60 ring-1 ring-teal-700"
                          : "border-emerald-200 bg-emerald-50/30 hover:bg-emerald-50/60"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StatusBadge variant="confirmed">Confirmed</StatusBadge>
                        <span className="text-xs font-medium text-stone-600">
                          Owner: {item.owner}
                        </span>
                      </div>
                      <p className="mt-2 text-sm font-semibold text-stone-900">
                        {item.interpretation}
                      </p>
                      <p className="mt-1 text-xs text-stone-700">
                        Exact quote: <span className="font-medium">&ldquo;{item.quote}&rdquo;</span>{" "}
                        <span className="text-stone-500">({item.category_label})</span>
                      </p>
                    </button>
                  );
                })
              ))}

            {activeTab === "unclear" &&
              (result.unclear.length === 0 ? (
                <p className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-600">
                  No vague, hedged, negated, or question wording was flagged in this request.
                </p>
              ) : (
                result.unclear.map((item) => {
                  const active = activeItemId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveItemId(active ? null : item.id)}
                      className={`w-full rounded-xl border p-3.5 text-left transition ${
                        active
                          ? "border-teal-700 bg-amber-50/80 ring-1 ring-teal-700"
                          : "border-amber-200 bg-amber-50/40 hover:bg-amber-50/70"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StatusBadge variant="unclear">Unclear</StatusBadge>
                        <span className="text-xs font-medium text-stone-600">
                          Owner: {item.owner}
                        </span>
                      </div>
                      <p className="mt-2 text-sm font-semibold text-stone-900">
                        {item.interpretation}
                      </p>
                      <p className="mt-1 text-xs text-stone-700">
                        Exact quote: <span className="font-medium">&ldquo;{item.quote}&rdquo;</span>{" "}
                        <span className="text-stone-500">({item.category_label})</span>
                      </p>
                      {item.gate_reasons?.length > 0 && (
                        <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-amber-950">
                          {item.gate_reasons.map((r, idx) => (
                            <li key={idx}>{r}</li>
                          ))}
                        </ul>
                      )}
                    </button>
                  );
                })
              ))}

            {activeTab === "missing" &&
              (result.missing.length === 0 ? (
                <p className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-600">
                  Every item in the website-project checklist was mentioned at least once.
                </p>
              ) : (
                result.missing.map((miss) => (
                  <div
                    key={miss.id}
                    className="rounded-xl border border-indigo-200 bg-indigo-50/35 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge variant="missing">Missing</StatusBadge>
                      <span className="text-xs font-medium uppercase tracking-wide text-indigo-900">
                        {miss.priority} priority · {miss.default_owner}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-semibold text-stone-900">{miss.label}</p>
                    <p className="mt-0.5 text-xs text-stone-700">{miss.description}</p>
                  </div>
                ))
              ))}
          </div>
        </div>
      </div>

      {/* Optional AI suggestions (never auto-added) */}
      {result.suggestions?.length > 0 && (
        <div className="mt-6 rounded-xl border border-violet-200 bg-violet-50/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-stone-900">
                Optional AI suggestions (not added automatically)
              </h3>
              <p className="text-xs text-stone-600">
                These ideas were not stated by the client. Add one only if you decide it belongs in
                the brief.
              </p>
            </div>
            <StatusBadge variant="suggestion">AI suggestion</StatusBadge>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {result.suggestions.map((sug) => {
              const isAdded = addedSuggestionIds.includes(sug.id);
              return (
                <div
                  key={sug.id}
                  className="flex flex-col justify-between rounded-xl border border-violet-200 bg-white p-3.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-violet-900">
                        {sug.category_label}
                      </span>
                      <span className="text-xs text-stone-500">Owner: {sug.owner}</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-stone-900">{sug.title}</p>
                    <p className="mt-1 text-xs text-stone-700">{sug.detail}</p>
                    <p className="mt-1 text-xs text-stone-500">Why suggested: {sug.why_suggested}</p>
                  </div>
                  <div className="mt-3">
                    <button
                      type="button"
                      disabled={isAdded}
                      onClick={() => onAddSuggestion(sug)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        isAdded
                          ? "cursor-default border-emerald-300 bg-emerald-50 text-emerald-900"
                          : "border-violet-300 bg-violet-50 text-violet-900 hover:bg-violet-100"
                      }`}
                    >
                      {isAdded ? (
                        "Added to brief (Entered by you)"
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Add to brief &amp; deliverables
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
