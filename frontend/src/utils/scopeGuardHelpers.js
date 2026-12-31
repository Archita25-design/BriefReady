/**
 * Pure helpers for Scope Guard state updates and approval wording.
 */

export const SAMPLE_FOLLOWUP_TEXT =
  "Customers order cakes, right? Can we also pay online? I won't send photos.";

function makeSpan(text, quote) {
  const start = text.indexOf(quote);
  if (start === -1) return [];
  return [{ start, end: start + quote.length, text: quote }];
}

/**
 * Whenever the follow-up message text changes, always clear old results and decisions
 * so old and new data can never be mixed.
 */
export function clearScopeResultsOnEdit(nextText) {
  return {
    followupText: nextText,
    result: null,
    decisions: {},
  };
}

/**
 * Detect question phrasing locally (mirrors backend vague_rules fallback for older responses).
 */
export function isQuestionQuote(quote) {
  const q = String(quote || "").trim();
  if (!q) return false;
  if (q.includes("?")) return true;
  return /^(can we|could we|should we|would we|do we|do you|does it|is it possible|what if|how about)\b/i.test(
    q
  );
}

/**
 * Return the initial short editable label for a Scope Guard finding.
 * Never returns the comparison explanation sentence (`summary`).
 */
export function getInitialProposedLabel(finding) {
  const proposed = String(finding?.proposed_item || "").trim();
  if (proposed) return proposed;
  return String(finding?.category_label || "Scope update").trim();
}

/**
 * Format the final brief/deliverable label when a user clicks Approve.
 * Question items are never worded as confirmed requirements unless the user explicitly unchecks markAsTbc.
 */
export function buildApprovedItemLabel({ finding, editedLabel, markAsTbc }) {
  const base = String(editedLabel || getInitialProposedLabel(finding)).trim();
  const treatAsQuestion = Boolean(finding?.is_question || isQuestionQuote(finding?.followup_quote));
  if (treatAsQuestion && markAsTbc) {
    return `${base} (to be confirmed)`;
  }
  return base;
}

export function buildSampleScopeResult(agreedItems = []) {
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
        proposed_item: "Cake ordering",
        is_question: true,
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
        proposed_item: "Online payment",
        is_question: true,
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
        proposed_item: "Client will not send photos",
        is_question: false,
        summary: content
          ? "Reverses the earlier agreement that the client would send photos."
          : "States the client will not provide photos; clarify who supplies images.",
        evidence_verified: Boolean(content),
      },
    ],
  };
}
