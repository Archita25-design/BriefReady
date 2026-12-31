import { buildWillWillNotList } from "./willListHelpers.js";
import { buildProofOfDoneItems } from "./proofOfDoneHelpers.js";

/**
 * Plain-text formatters for Copy buttons and .txt export.
 */

function originLabel(origin) {
  if (origin === "confirmed") return "Confirmed by exact quote";
  if (origin === "client_choice") return "Confirmed by client choice";
  if (origin === "scope_change") return "Updated from follow-up";
  if (origin === "user") return "Entered by you";
  return "To be confirmed";
}

function questionStatusText(answer) {
  if (!answer) return "Open";
  if (answer.choice === "not_sure") return "Client: Not sure";
  if (answer.choice === "you_decide") return "Client: You decide";
  if (answer.note?.trim()) return `Client answer: ${answer.note.trim()}`;
  return "Open";
}

function formatFieldEvidence(item, indent = "  ") {
  if (item.origin === "client_choice") {
    const extra = [];
    if (item.client_said_quote) {
      extra.push(`\n${indent}Client said: ${item.client_said_quote}`);
    }
    if (item.client_choice_label) {
      extra.push(`\n${indent}Client choice: ${item.client_choice_label}`);
    }
    return extra.join("");
  }
  if (item.earlier_choice_label || item.earlier_quote || item.later_quote) {
    const extra = [];
    if (item.earlier_choice_label) {
      extra.push(`\n${indent}Earlier choice: ${item.earlier_choice_label}`);
    }
    if (item.earlier_quote) {
      extra.push(`\n${indent}Client said earlier: ${item.earlier_quote}`);
    }
    if (item.later_quote) {
      extra.push(`\n${indent}Client said later: ${item.later_quote}`);
    }
    return extra.join("");
  }
  return item.evidence_quote ? `\n${indent}Evidence: "${item.evidence_quote}"` : "";
}

export function formatBriefText({ result, briefFields, deliverables }) {
  const lines = [
    "BRIEFREADY — PROJECT BRIEF",
    result?.is_sample ? "[SAMPLE RESULT — Cached bakery example]" : "",
    "=".repeat(40),
    "",
    "ORIGINAL REQUEST:",
    result?.original_text || "(None)",
    "",
    "PROJECT BRIEF FIELDS:",
    ...briefFields.map(
      (f) =>
        `- ${f.label} (${f.owner}): ${f.display_value} [${originLabel(f.origin)}]${formatFieldEvidence(f, "  ")}`
    ),
    "",
    "DELIVERABLES CHECKLIST:",
    ...(deliverables.length
      ? deliverables.map(
          (d) =>
            `[${d.checked ? "x" : " "}] ${d.title} (${d.owner}) [${originLabel(d.origin)}]${formatFieldEvidence(d, "    ")}`
        )
      : ["- No confirmed deliverables yet. Resolve unclear and missing items first."]),
    "",
  ];
  return lines.filter((line, i) => !(i === 1 && line === "")).join("\n");
}

export function formatQuestionsText({ result, questions, questionAnswers }) {
  const lines = [
    "BRIEFREADY — CLIENT QUESTIONS",
    result?.is_sample ? "[SAMPLE RESULT — Cached bakery example]" : "",
    "=".repeat(40),
    "",
  ];
  if (!questions.length) {
    lines.push("No open questions remaining.");
  } else {
    questions.forEach((q) => {
      const ans = questionAnswers[q.id];
      lines.push(
        `${q.rank}. [${q.priority.toUpperCase()}] ${q.category}: ${q.question}`,
        `   Why we ask: ${q.why_we_ask}`,
        ...(q.related_quote ? [`   Quote from message: "${q.related_quote}"`] : []),
        `   Status: ${questionStatusText(ans)}`,
        ""
      );
    });
  }
  return lines.filter((line, i) => !(i === 1 && line === "")).join("\n");
}

export function formatFullExport({
  result,
  briefFields,
  deliverables,
  questions,
  questionAnswers,
  clientChoices = {},
  proofDoneChecked = {},
}) {
  const sections = [
    formatBriefText({ result, briefFields, deliverables }),
    "",
    formatQuestionsText({ result, questions, questionAnswers }),
  ];

  const { willItems, willNotItems } = buildWillWillNotList(deliverables);
  if (willItems.length || willNotItems.length) {
    sections.push(
      "WILL / WILL NOT LIST (approved items only):",
      "Will include:",
      ...(willItems.length
        ? willItems.map((i) => `- ${i.title} (${i.owner}) [${originLabel(i.origin)}]`)
        : ["- None approved yet."]),
      "Will not include:",
      ...(willNotItems.length
        ? willNotItems.map((i) => `- ${i.title} (${i.owner}) [${originLabel(i.origin)}]`)
        : ["- No explicit exclusions approved yet."]),
      ""
    );
  }

  const choiceEntries = Object.entries(clientChoices || {});
  if (choiceEntries.length) {
    sections.push(
      "CLIENT PREVIEW CHOICES:",
      ...choiceEntries.map(([, c]) => {
        const label =
          c.status === "confirmed_by_client_choice"
            ? "Confirmed by client choice"
            : "Not sure — to be confirmed";
        const detail = c.customText ? `${c.optionLabel}: ${c.customText}` : c.optionLabel;
        return `- ${c.decisionTitle} -> ${detail} [${label}] (Owner: ${c.owner})`;
      }),
      ""
    );
  }

  const { items: proofItems } = buildProofOfDoneItems(deliverables);
  if (proofItems.length) {
    sections.push(
      "PROOF OF DONE CHECKLIST (approved inclusions only):",
      ...proofItems.map(
        (p) =>
          `[${proofDoneChecked[p.id] ? "x" : " "}] ${p.checkText} (Owner: ${p.owner}) — ${p.title}`
      ),
      ""
    );
  }

  if (result?.unclear?.length) {
    sections.push(
      "UNCLEAR ITEMS (need clarification):",
      ...result.unclear.map(
        (u) =>
          `- "${u.quote}" — ${u.interpretation} (${u.owner})\n  Reasons: ${u.gate_reasons.join("; ")}`
      ),
      ""
    );
  }

  if (result?.missing?.length) {
    sections.push(
      "MISSING CHECKLIST ITEMS:",
      ...result.missing.map(
        (m) => `- [${m.priority.toUpperCase()}] ${m.label}: ${m.description}`
      ),
      ""
    );
  }

  return sections.join("\n");
}

export function downloadTextFile(filename, content) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
