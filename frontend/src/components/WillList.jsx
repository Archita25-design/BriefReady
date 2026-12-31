import React, { useMemo, useState } from "react";
import { Check, CheckCircle2, Copy, XCircle } from "lucide-react";
import { buildWillWillNotList } from "../utils/willListHelpers.js";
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

function originText(origin) {
  if (origin === "confirmed") return "Confirmed by exact quote";
  if (origin === "client_choice") return "Confirmed by client choice";
  if (origin === "scope_change") return "Updated from follow-up";
  return "Entered by you";
}

function ItemMeta({ item }) {
  if (item.origin === "client_choice") {
    return (
      <div className="mt-1 space-y-0.5 text-xs text-stone-700">
        {item.client_said_quote && (
          <p>
            <strong className="font-semibold text-stone-800">Client said:</strong>{" "}
            {item.client_said_quote}
          </p>
        )}
        {item.client_choice_label && (
          <p>
            <strong className="font-semibold text-teal-900">Client choice:</strong>{" "}
            {item.client_choice_label}
          </p>
        )}
      </div>
    );
  }

  if (item.earlier_choice_label || item.earlier_quote || item.later_quote) {
    return (
      <div className="mt-1 space-y-0.5 text-xs text-stone-700">
        {item.earlier_choice_label && (
          <p>
            <strong className="font-semibold text-teal-900">Earlier choice:</strong>{" "}
            {item.earlier_choice_label}
          </p>
        )}
        {item.earlier_quote && (
          <p>
            <strong className="font-semibold text-stone-800">Client said earlier:</strong>{" "}
            {item.earlier_quote}
          </p>
        )}
        {item.later_quote && (
          <p>
            <strong className="font-semibold text-sky-900">Client said later:</strong>{" "}
            {item.later_quote}
          </p>
        )}
      </div>
    );
  }

  if (item.evidence_quote) {
    return (
      <p className="mt-1 text-xs text-stone-600">
        Quote: &ldquo;{item.evidence_quote}&rdquo;
      </p>
    );
  }

  return null;
}

export default function WillList({ deliverables, openFieldCount = 0 }) {
  const [copied, setCopied] = useState(false);

  const { willItems, willNotItems, excludedOpenCount } = useMemo(
    () => buildWillWillNotList(deliverables),
    [deliverables]
  );

  const totalExcludedOpen = excludedOpenCount + openFieldCount;

  const handleCopy = async () => {
    const lines = [
      "BRIEFREADY — WILL / WILL NOT LIST (approved items only)",
      "=".repeat(44),
      "",
      "WILL INCLUDE:",
      ...(willItems.length
        ? willItems.map((i) => `- ${i.title} (${i.owner}) [${originText(i.origin)}]`)
        : ["- None approved yet."]),
      "",
      "WILL NOT INCLUDE:",
      ...(willNotItems.length
        ? willNotItems.map((i) => `- ${i.title} (${i.owner}) [${originText(i.origin)}]`)
        : ["- No explicit exclusions approved yet."]),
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
      aria-labelledby="will-list-heading"
      className="rounded-2xl border border-[#e6e2d8] bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="will-list-heading"
            className="font-serif text-xl font-semibold tracking-tight text-stone-900"
          >
            7. Will / Will Not List
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Built automatically from <strong className="font-semibold text-stone-800">approved items only</strong>.
            Open &ldquo;To be confirmed&rdquo; items are left out, and replaced items show only
            their latest approved version.
          </p>
        </div>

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
              Copy Will / Will Not
            </>
          )}
        </button>
      </div>

      {totalExcludedOpen > 0 && (
        <p className="mt-3 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-700">
          {totalExcludedOpen} &ldquo;To be confirmed&rdquo; item(s) are intentionally excluded from
          both lists until confirmed or approved.
        </p>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {/* WILL */}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-4">
          <div className="flex items-center justify-between gap-2 border-b border-emerald-200 pb-2">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-950">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              <span>Will include</span>
            </h3>
            <span className="text-xs font-semibold text-emerald-900">{willItems.length}</span>
          </div>

          {willItems.length === 0 ? (
            <p className="mt-3 text-xs text-stone-600">
              No approved inclusions yet. Confirm quotes, pick preview choices, or approve items.
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {willItems.map((item) => (
                <li
                  key={item.id}
                  className="rounded-lg border border-emerald-200/80 bg-white p-3"
                >
                  <p className="text-sm font-semibold text-stone-900">{item.title}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {originBadge(item.origin)}
                    <span className="text-xs text-stone-500">Owner: {item.owner}</span>
                  </div>
                  <ItemMeta item={item} />
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* WILL NOT */}
        <div className="rounded-xl border border-rose-200 bg-rose-50/30 p-4">
          <div className="flex items-center justify-between gap-2 border-b border-rose-200 pb-2">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-rose-950">
              <XCircle className="h-4 w-4 text-rose-700" aria-hidden="true" />
              <span>Will not include</span>
            </h3>
            <span className="text-xs font-semibold text-rose-900">{willNotItems.length}</span>
          </div>

          {willNotItems.length === 0 ? (
            <p className="mt-3 text-xs text-stone-600">
              No approved exclusions yet. Approved &ldquo;no / will not&rdquo; scope updates will
              appear here.
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {willNotItems.map((item) => (
                <li
                  key={item.id}
                  className="rounded-lg border border-rose-200/80 bg-white p-3"
                >
                  <p className="text-sm font-semibold text-stone-900">{item.title}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {originBadge(item.origin)}
                    <span className="text-xs text-stone-500">Owner: {item.owner}</span>
                  </div>
                  <ItemMeta item={item} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
