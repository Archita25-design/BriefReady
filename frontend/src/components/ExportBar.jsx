import React, { useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import {
  downloadTextFile,
  formatBriefText,
  formatFullExport,
  formatQuestionsText,
} from "../utils/exportText.js";

export default function ExportBar({
  result,
  briefFields,
  deliverables,
  questions,
  questionAnswers,
  clientChoices,
  proofDoneChecked,
}) {
  const [copiedKey, setCopiedKey] = useState(null);

  const copy = async (key, content) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Fallback via hidden textarea if clipboard API is unavailable
      const ta = document.createElement("textarea");
      ta.value = content;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const handleDownload = () => {
    const content = formatFullExport({
      result,
      briefFields,
      deliverables,
      questions,
      questionAnswers,
      clientChoices,
      proofDoneChecked,
    });
    const suffix = result?.is_sample ? "sample" : "project";
    downloadTextFile(`briefready-${suffix}-brief.txt`, content);
  };

  return (
    <section
      aria-label="Copy and export controls"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e6e2d8] bg-white p-4 shadow-xs"
    >
      <p className="text-sm font-medium text-stone-800">Share or save this brief</p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() =>
            copy("brief", formatBriefText({ result, briefFields, deliverables }))
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
        >
          {copiedKey === "brief" ? (
            <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          ) : (
            <Copy className="h-4 w-4" aria-hidden="true" />
          )}
          {copiedKey === "brief" ? "Brief copied" : "Copy brief"}
        </button>

        <button
          type="button"
          onClick={() =>
            copy("questions", formatQuestionsText({ result, questions, questionAnswers }))
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
        >
          {copiedKey === "questions" ? (
            <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          ) : (
            <Copy className="h-4 w-4" aria-hidden="true" />
          )}
          {copiedKey === "questions" ? "Questions copied" : "Copy questions"}
        </button>

        <button
          type="button"
          onClick={() =>
            copy(
              "all",
              formatFullExport({
                result,
                briefFields,
                deliverables,
                questions,
                questionAnswers,
                clientChoices,
                proofDoneChecked,
              })
            )
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
        >
          {copiedKey === "all" ? (
            <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          ) : (
            <Copy className="h-4 w-4" aria-hidden="true" />
          )}
          {copiedKey === "all" ? "Full text copied" : "Copy all"}
        </button>

        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-stone-800"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Export .txt
        </button>
      </div>
    </section>
  );
}
