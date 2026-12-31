import assert from "node:assert/strict";
import test from "node:test";
import {
  buildApprovedItemLabel,
  buildSampleScopeResult,
  clearScopeResultsOnEdit,
  getInitialProposedLabel,
} from "./scopeGuardHelpers.js";

test("editing follow-up text always clears old results and decisions", () => {
  const next = clearScopeResultsOnEdit("New message text");
  assert.equal(next.followupText, "New message text");
  assert.equal(next.result, null);
  assert.deepEqual(next.decisions, {});
});

test("sample follow-up uses short proposed labels, never comparison explanations", () => {
  const sample = buildSampleScopeResult([
    {
      id: "core_features",
      label: "Core Features & Ordering",
      category: "core_features",
      text: "Order cakes",
      origin: "confirmed",
    },
    {
      id: "content_media",
      label: "Content, Copy & Photos",
      category: "content_media",
      text: "Client supplies photos",
      origin: "confirmed",
    },
  ]);

  const newWork = sample.findings.find((f) => f.classification === "new_work");
  assert.equal(newWork.proposed_item, "Online payment");
  assert.equal(newWork.is_question, true);
  assert.notEqual(newWork.proposed_item, newWork.summary);

  const contradiction = sample.findings.find((f) => f.classification === "contradiction");
  assert.equal(contradiction.proposed_item, "Client will not send photos");
  assert.equal(contradiction.is_question, false);
  assert.notEqual(contradiction.proposed_item, contradiction.summary);
});

test("question finding is marked to be confirmed by default instead of confirmed requirement", () => {
  const finding = {
    followup_quote: "Can we also pay online?",
    proposed_item: "Online payment",
    summary: "Adds an online payment request not currently agreed in the brief.",
    is_question: true,
    category_label: "Payments & Checkout",
  };
  assert.equal(
    buildApprovedItemLabel({ finding, editedLabel: "Online payment", markAsTbc: true }),
    "Online payment (to be confirmed)"
  );
  assert.equal(
    buildApprovedItemLabel({ finding, editedLabel: "Online payment (card/UPI)", markAsTbc: true }),
    "Online payment (card/UPI) (to be confirmed)"
  );
});

test("contradiction finding keeps user-edited short label without explanation text", () => {
  const finding = {
    followup_quote: "I won't send photos.",
    proposed_item: "Client will not send photos",
    summary: "Reverses the earlier agreement that the client would send photos.",
    is_question: false,
    category_label: "Content, Copy & Photos",
  };
  assert.equal(getInitialProposedLabel(finding), "Client will not send photos");
  assert.equal(
    buildApprovedItemLabel({ finding, editedLabel: "Builder to source stock photos", markAsTbc: false }),
    "Builder to source stock photos"
  );
});

test("fallback label avoids summary when backend omits proposed_item", () => {
  const finding = {
    proposed_item: "",
    summary: "Adds an online payment request not currently agreed in the brief.",
    category_label: "Payments & Checkout",
  };
  assert.equal(getInitialProposedLabel(finding), "Payments & Checkout");
});
