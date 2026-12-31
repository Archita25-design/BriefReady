import React, { useState } from "react";
import { Check, Copy } from "lucide-react";
import StatusBadge from "./StatusBadge.jsx";

const PRIORITY_STYLE = {
  high: "bg-rose-50 text-rose-900 border-rose-200",
  medium: "bg-amber-50 text-amber-900 border-amber-200",
  low: "bg-stone-100 text-stone-700 border-stone-300",
};

export default function QuestionsPanel({ questions, answers, onUpdateAnswer }) {
  const [copiedId, setCopiedId] = useState(null);

  const handleCopyOne = async (q) => {
    try {
      await navigator.clipboard.writeText(`${q.question}\n(Why we ask: ${q.why_we_ask})`);
      setCopiedId(q.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <section
      aria-labelledby="questions-heading"
      className="rounded-2xl border border-[#e6e2d8] bg-white p-5 shadow-xs sm:p-6"
    >
      <div>
        <h2
          id="questions-heading"
          className="font-serif text-xl font-semibold tracking-tight text-stone-900"
        >
          4. Prioritised Client Questions
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          Ranked from highest impact to lowest. Every question includes &ldquo;Why we ask&rdquo;,
          plus &ldquo;Not sure&rdquo; and &ldquo;You decide&rdquo; options.
        </p>
      </div>

      {questions.length === 0 ? (
        <p className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-600">
          No open questions remain for this request.
        </p>
      ) : (
        <ol className="mt-4 space-y-3">
          {questions.map((q) => {
            const ans = answers[q.id] || { choice: "", note: "" };
            return (
              <li
                key={q.id}
                className="rounded-xl border border-stone-200 bg-[#fcfbf9] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-stone-900 px-2 py-0.5 text-xs font-semibold text-white">
                      #{q.rank}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-xs font-medium capitalize ${
                        PRIORITY_STYLE[q.priority] || PRIORITY_STYLE.medium
                      }`}
                    >
                      {q.priority} priority
                    </span>
                    <StatusBadge variant={q.source_status === "unclear" ? "unclear" : "missing"}>
                      {q.source_status === "unclear" ? "From unclear quote" : "Missing checklist item"}
                    </StatusBadge>
                    <span className="text-xs font-medium text-stone-600">{q.category}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopyOne(q)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
                  >
                    {copiedId === q.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </button>
                </div>

                <p className="mt-2.5 text-sm font-semibold text-stone-900">{q.question}</p>
                <p className="mt-1 text-xs leading-relaxed text-stone-700">
                  <strong className="font-semibold text-stone-800">Why we ask:</strong>{" "}
                  {q.why_we_ask}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={ans.choice === "not_sure"}
                    onClick={() =>
                      onUpdateAnswer(q.id, {
                        ...ans,
                        choice: ans.choice === "not_sure" ? "" : "not_sure",
                      })
                    }
                    className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                      ans.choice === "not_sure"
                        ? "border-amber-700 bg-amber-100 text-amber-950"
                        : "border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    Not sure
                  </button>

                  <button
                    type="button"
                    aria-pressed={ans.choice === "you_decide"}
                    onClick={() =>
                      onUpdateAnswer(q.id, {
                        ...ans,
                        choice: ans.choice === "you_decide" ? "" : "you_decide",
                      })
                    }
                    className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                      ans.choice === "you_decide"
                        ? "border-teal-700 bg-teal-100 text-teal-950"
                        : "border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    You decide
                  </button>

                  <label htmlFor={`q-note-${q.id}`} className="sr-only">
                    Optional client answer for question {q.rank}
                  </label>
                  <input
                    id={`q-note-${q.id}`}
                    type="text"
                    value={ans.note || ""}
                    onChange={(e) =>
                      onUpdateAnswer(q.id, {
                        ...ans,
                        choice: e.target.value.trim() ? "" : ans.choice,
                        note: e.target.value,
                      })
                    }
                    placeholder="Record client's reply (optional)"
                    className="min-w-[200px] flex-1 rounded-lg border border-stone-300 bg-white px-3 py-1 text-xs text-stone-900"
                  />
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
