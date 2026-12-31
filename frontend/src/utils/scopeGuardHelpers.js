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
 * Detect negation phrasing in a client follow-up quote (mirrors backend vague_rules).
 * Used as a data-driven exclusion signal independent of the brief/deliverable label wording.
 */
export function isNegatedQuote(quote) {
  const q = String(quote || "").trim();
  if (!q) return false;
  return /\b(not|no|never|none|nothing|neither|nor|without|except|unless|exclude|excluding|skip|hold off|no longer|don't|do not|doesn't|does not|didn't|did not|won't|will not|can't|cannot|shouldn't|should not|wouldn't|would not|couldn't|could not|isn't|is not|aren't|are not)\b/i.test(
    q
  );
}

/**
 * Removal verbs (remove, drop, cancel, delete) count as exclusions ONLY for Contradiction findings.
 * Statements like "Customers can cancel bookings" stay inclusions.
 */
export function isRemovalContradiction(finding) {
  if (!finding || finding.classification !== "contradiction") return false;
  const text = `${finding.followup_quote || ""} ${finding.proposed_item || ""}`;
  return /\b(remove|drop|cancel|delete)\b/i.test(text);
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

/**
 * Determine honest origin label after approving a Scope Guard finding.
 * - `open` if marked "(to be confirmed)" (question wording)
 * - `user` ("Entered by you") ONLY if the user edited the proposed text
 * - `scope_change` ("Updated from follow-up") when approved as-is without editing
 */
export function resolveApprovedOrigin({ wasEdited, markAsTbc }) {
  if (markAsTbc) return "open";
  if (wasEdited) return "user";
  return "scope_change";
}

export const PREVIEW_CATEGORY_LABELS = {
  core_features: "Core Features & Ordering",
  payment: "Payments & Checkout",
  pages_structure: "Pages & Structure",
  maintenance_handover: "Updates & Handover",
};

/**
 * Find an existing confirmed preview choice (or approved item) in any of the 4 preview
 * categories (`core_features`, `payment`, `pages_structure`, `maintenance_handover`)
 * that a non-`already_agreed` follow-up finding would conflict with.
 */
export function findConflictingChoiceDeliverable(finding, deliverables = []) {
  if (!finding || finding.classification === "already_agreed") return null;
  const targetKey = finding.matched_agreed_id || finding.category;
  const targetLabel = PREVIEW_CATEGORY_LABELS[targetKey];
  if (!targetLabel) return null;

  const choiceId = `choice-${targetKey}`;
  const byChoiceId = deliverables.find((d) => d.id === choiceId);
  if (byChoiceId) return byChoiceId;

  // Only treat other approved items as a conflicting choice if they share the exact category
  return (
    deliverables.find(
      (d) =>
        (d.origin === "client_choice" || d.origin === "scope_change" || d.origin === "user") &&
        d.category === targetLabel
    ) || null
  );
}

/**
 * Pure updater applied ONLY when the user clicks Approve on a Scope Guard finding.
 * Guarantees:
 * - Unconfirmed questions (`markAsTbc === true`) NEVER overwrite a confirmed preview choice.
 * - Conflicting approved updates for `payment` or `core_features` replace the old item in place
 *   (never keeping both!) and preserve `earlier_choice_label` / `earlier_quote` / `later_quote`.
 * - For contradictions, replaces the matched deliverable in place instead of duplicating it.
 */
export function applyScopeFindingApproval({
  briefFields,
  deliverables,
  originalBriefFields = [],
  finding,
  finalLabel,
  markAsTbc = false,
  wasEdited = false,
}) {
  const approvedLabel = String(
    finalLabel || finding?.proposed_item || finding?.category_label || "Scope update"
  ).trim();
  const targetKey = finding?.matched_agreed_id || finding?.category;
  const origin = resolveApprovedOrigin({ wasEdited, markAsTbc });

  const conflictingChoice = findConflictingChoiceDeliverable(finding, deliverables);

  // Invariant: an unconfirmed question MUST NEVER overwrite a confirmed choice.
  if (conflictingChoice && markAsTbc) {
    return {
      briefFields,
      deliverables,
      origin: null,
      blocked: true,
      replacedChoiceKey: null,
      warning: `Blocked: "${conflictingChoice.title}" is a confirmed choice. An unconfirmed question cannot overwrite it.`,
    };
  }

  const currentField = briefFields.find((f) => f.key === targetKey);
  const originalField = originalBriefFields.find((f) => f.key === targetKey);
  const fieldEarlierQuote =
    currentField?.earlier_quote ||
    currentField?.client_said_quote ||
    currentField?.evidence_quote ||
    originalField?.evidence_quote ||
    null;
  const fieldEarlierChoiceLabel =
    currentField?.earlier_choice_label ||
    currentField?.client_choice_label ||
    conflictingChoice?.client_choice_label ||
    (conflictingChoice?.origin === "client_choice" ? conflictingChoice.title : null);

  const isContradiction = finding?.classification === "contradiction";
  const shouldReplace = isContradiction || Boolean(conflictingChoice);
  const isExclusion = Boolean(
    finding?.is_exclusion ||
      isNegatedQuote(finding?.followup_quote) ||
      isRemovalContradiction(finding)
  );

  const nextBriefFields = briefFields.map((f) => {
    if (f.key !== targetKey) return f;
    const updatedValue = shouldReplace
      ? approvedLabel
      : f.value
        ? `${f.value}; ${approvedLabel}`
        : approvedLabel;
    return {
      ...f,
      value: updatedValue,
      display_value: updatedValue,
      origin,
      classification: finding.classification,
      is_exclusion: isExclusion,
      evidence_quote: null,
      client_said_quote: shouldReplace ? null : f.client_said_quote || null,
      client_choice_label: shouldReplace ? null : f.client_choice_label || null,
      earlier_choice_label: shouldReplace ? fieldEarlierChoiceLabel : f.earlier_choice_label || null,
      earlier_quote: shouldReplace ? fieldEarlierQuote : f.earlier_quote || null,
      later_quote: finding.followup_quote,
    };
  });

  let nextDeliverables = deliverables;

  if (shouldReplace) {
    const matchIdx = conflictingChoice
      ? deliverables.findIndex((d) => d.id === conflictingChoice.id)
      : deliverables.findIndex((d) => {
          if (d.id === `choice-${targetKey}`) return true;
          if (
            fieldEarlierQuote &&
            (d.evidence_quote === fieldEarlierQuote || d.client_said_quote === fieldEarlierQuote)
          ) {
            return true;
          }
          if (finding.matched_agreed_label && d.category === finding.matched_agreed_label) {
            return true;
          }
          if (finding.category_label && d.category === finding.category_label) {
            return true;
          }
          return false;
        });

    if (matchIdx !== -1) {
      nextDeliverables = deliverables.map((d, idx) => {
        if (idx !== matchIdx) return d;
        const earlierQuote =
          d.earlier_quote ||
          d.client_said_quote ||
          d.evidence_quote ||
          fieldEarlierQuote ||
          null;
        const earlierChoiceLabel =
          d.earlier_choice_label ||
          d.client_choice_label ||
          (d.origin === "client_choice" ? d.title : null);
        return {
          ...d,
          title: approvedLabel,
          origin,
          classification: finding.classification,
          is_exclusion: isExclusion,
          evidence_quote: null,
          client_said_quote: null,
          client_choice_label: null,
          earlier_choice_label: earlierChoiceLabel,
          earlier_quote: earlierQuote,
          later_quote: finding.followup_quote,
          checked: false,
        };
      });
    } else {
      nextDeliverables = [
        ...deliverables,
        {
          id: `sg-del-${finding.id}`,
          title: approvedLabel,
          category: finding.category_label,
          owner: finding.owner,
          evidence_quote: null,
          earlier_choice_label: fieldEarlierChoiceLabel,
          earlier_quote: fieldEarlierQuote,
          later_quote: finding.followup_quote,
          classification: finding.classification,
          is_exclusion: isExclusion,
          origin,
          checked: false,
        },
      ];
    }
  } else if (finding?.classification === "new_work") {
    nextDeliverables = [
      ...deliverables,
      {
        id: `sg-del-${finding.id}`,
        title: approvedLabel,
        category: finding.category_label,
        owner: finding.owner,
        evidence_quote: null,
        earlier_choice_label: null,
        earlier_quote: null,
        later_quote: finding.followup_quote,
        classification: finding.classification,
        is_exclusion: isExclusion,
        origin,
        checked: false,
      },
    ];
  }

  return {
    briefFields: nextBriefFields,
    deliverables: nextDeliverables,
    origin,
    blocked: false,
    replacedChoiceKey:
      conflictingChoice && Object.prototype.hasOwnProperty.call(PREVIEW_CATEGORY_LABELS, targetKey)
        ? targetKey
        : null,
    warning: conflictingChoice
      ? `Replaced earlier choice "${conflictingChoice.title}" with "${approvedLabel}" and preserved its history.`
      : null,
  };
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
        is_exclusion: false,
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
        is_exclusion: false,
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
        is_exclusion: true,
        summary: content
          ? "Reverses the earlier agreement that the client would send photos."
          : "States the client will not provide photos; clarify who supplies images.",
        evidence_verified: Boolean(content),
      },
    ],
  };
}
