/**
 * Pure builder for the Will / Will Not scope boundary list.
 *
 * Rules:
 * - Includes ONLY approved items (`confirmed`, `client_choice`, `scope_change`, `user`).
 * - Excludes anything with `origin === "open"` or worded as "(to be confirmed)".
 * - Expects replaced items to already be updated in place so only the latest approved version appears.
 */

import { isNegatedQuote, isRemovalContradiction } from "./scopeGuardHelpers.js";

const APPROVED_ORIGINS = new Set(["confirmed", "client_choice", "scope_change", "user"]);

const TBC_RE = /\(\s*to be confirmed\s*\)|^to be confirmed$/i;

const EXCLUSION_RE =
  /^(?:no\b|not\b|excluded\b|exclude\b|out of scope\b|without\b|skip\b)|\b(?:will not|won't|do not|don't|does not|doesn't|should not|shouldn't|cannot|can't|not included|not part of|out of scope|excluded from)\b/i;

/**
 * Strip parenthetical clarifications so phrases like
 * "Pay on collection or delivery (no online payment gateway in v1)" stay classified as WILL.
 */
function mainClause(text) {
  return String(text || "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isApprovedItem(item) {
  if (!item || !APPROVED_ORIGINS.has(item.origin)) return false;
  const title = String(item.title || "").trim();
  if (!title) return false;
  if (TBC_RE.test(title)) return false;
  return true;
}

export function isExclusionStatement(text) {
  const clause = mainClause(text);
  if (!clause) return false;
  return EXCLUSION_RE.test(clause);
}

/**
 * Determine whether an approved item belongs in "Will not include".
 * Prefers structured finding data (`is_exclusion`) and the follow-up quote's own negation
 * (`later_quote`) over the editable label wording.
 */
export function isExclusionItem(item) {
  if (!item) return false;
  if (item.is_exclusion === true) return true;
  if (item.later_quote && isNegatedQuote(item.later_quote)) return true;
  if (
    isRemovalContradiction({
      classification: item.classification,
      followup_quote: item.later_quote,
      proposed_item: item.title,
    })
  ) {
    return true;
  }
  return isExclusionStatement(item.title);
}

/**
 * Build `{ willItems, willNotItems, excludedOpenCount }` strictly from approved deliverables.
 */
export function buildWillWillNotList(deliverables = []) {
  const willItems = [];
  const willNotItems = [];
  let excludedOpenCount = 0;

  for (const item of deliverables) {
    if (!isApprovedItem(item)) {
      if (item && String(item.title || "").trim()) {
        excludedOpenCount += 1;
      }
      continue;
    }

    if (isExclusionItem(item)) {
      willNotItems.push(item);
    } else {
      willItems.push(item);
    }
  }

  return {
    willItems,
    willNotItems,
    excludedOpenCount,
  };
}
