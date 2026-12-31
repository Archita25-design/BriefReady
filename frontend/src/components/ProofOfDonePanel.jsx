import React, { useMemo, useState } from "react";
import { Check, ClipboardCheck, Copy } from "lucide-react";
import { buildProofOfDoneItems } from "../utils/proofOfDoneHelpers.js";
import StatusBadge from "./StatusBadge.jsx";

function originBadge(origin) {
  if (origin === "confirmed") return <StatusBadge variant="confirmed">Confirmed quote</StatusBadge>;
  if (origin === "client_choice") {
    return <StatusBadge variant="client_choice">Confirmed by client choice</StatusBadge>;
  }
  if (origin === "scope_change") {
    return <StatusBadge variant="scope_change">Updated from follow-up</StatusBadge>;
  }
  return <StatusBadge variant="user">Entered by you</StatusBadge>;
}

export default function ProofOfDonePanel({
  deliverables,
  openFieldCount = 0,
  checkedMap = {},
  onToggleChecked,
}) {
  const [copied, setCopied] = useState(false);

  const { items, excludedWillNotCount, excludedOpenCount } = useMemo(
    () => buildProofOfDoneItems(deliverables),
    [deliverables]
  );

  const totalOpenExcluded = excludedOpenCount + openFieldCount;
  const doneCount = items.filter((i) => Boolean(checkedMap[i.id])).length;

  const handleCopy = async () => {
    const lines = [
      "BRIEFREADY — PROOF OF DONE CHECKLIST (approved inclusions only)",
      "=".repeat(44),
      ...(items.length
        ? items.map(
            (i) =>
              `[${checkedMap[i.id] ? "x" : " "}] ${i.checkText} (Owner: ${i.owner}) — ${i.title}`
          )
        : ["No approved items ready for Proof of Done yet."]),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <section
      aria-labelledby="proof-done-heading"
      className="rounded-2xl border border-[#e6e2d8] bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="proof-done-heading"
            className="font-serif text-xl font-semibold tracking-tight text-stone-900"
          >
            8. Proof of Done Checklist
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Clear sign-off checks with an explicit owner for each{" "}
            <strong className="font-semibold text-stone-800">approved</strong> inclusion. Excludes
            &ldquo;To be confirmed&rdquo; and &ldquo;Will not include&rdquo; items.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-stone-50 px-3 py-1 text-xs font-semibold text-stone-800">
            <ClipboardCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            {doneCount} / {items.length} signed off
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                Copy Proof of Done
              </>
            )}
          </button>
        </div>
      </div>

      {(totalOpenExcluded > 0 || excludedWillNotCount > 0) && (
        <p className="mt-3 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-700">
          Excluded from sign-off checklist: {totalOpenExcluded} &ldquo;To be confirmed&rdquo;
          item(s) and {excludedWillNotCount} &ldquo;Will not include&rdquo; item(s).
        </p>
      )}

      {items.length === 0 ? (
        <p className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-600">
          No approved inclusions yet. Once items are confirmed, they will appear here with a
          sign-off check and owner.
        </p>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {items.map((item) => {
            const isChecked = Boolean(checkedMap[item.id]);
            return (
              <li
                key={item.id}
                className={`rounded-xl border p-3.5 transition ${
                  isChecked
                    ? "border-emerald-300 bg-emerald-50/40"
                    : "border-stone-200 bg-[#fcfbf9]"
                }`}
              >
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => onToggleChecked(item.id)}
                    className="mt-1 h-4 w-4 rounded border-stone-300 accent-teal-700"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-semibold ${
                        isChecked ? "text-stone-600 line-through" : "text-stone-900"
                      }`}
                    >
                      {item.checkText}
                    </p>
                    <p className="mt-0.5 text-xs text-stone-600">For: {item.title}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {originBadge(item.origin)}
                      <span className="rounded-full border border-stone-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-stone-800">
                        Owner: {item.owner}
                      </span>
                      <span className="text-xs text-stone-500">{item.category}</span>
                    </div>
                  </div>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
