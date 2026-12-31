import assert from "node:assert/strict";
import test from "node:test";
import {
  applyScopeFindingApproval,
  buildApprovedItemLabel,
  buildSampleScopeResult,
  clearScopeResultsOnEdit,
  findConflictingChoiceDeliverable,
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

test("approving contradiction replaces matched deliverable, keeps earlier/later history, and labels unedited text as scope_change", () => {
  const briefFields = [
    {
      key: "project_goal",
      label: "Project Goal & Business",
      value: "Bakery website",
      display_value: "Bakery website",
      origin: "confirmed",
      owner: "Client",
      evidence_quote: "website for my bakery",
    },
    {
      key: "content_media",
      label: "Content, Copy & Photos",
      value: "Client will supply photos for the website",
      display_value: "Client will supply photos for the website",
      origin: "confirmed",
      owner: "Client",
      evidence_quote: "I'll send photos",
    },
  ];
  const deliverables = [
    {
      id: "del-1",
      title: "Build a website for the client's bakery business",
      category: "Project Goal & Business",
      owner: "Client",
      evidence_quote: "website for my bakery",
      origin: "confirmed",
      checked: false,
    },
    {
      id: "del-3",
      title: "Client will supply photos for the website",
      category: "Content, Copy & Photos",
      owner: "Client",
      evidence_quote: "I'll send photos",
      origin: "confirmed",
      checked: true,
    },
  ];
  const finding = {
    id: "sg-sample-3",
    classification: "contradiction",
    followup_quote: "I won't send photos.",
    matched_agreed_id: "content_media",
    matched_agreed_label: "Content, Copy & Photos",
    category: "content_media",
    category_label: "Content, Copy & Photos",
    owner: "Client",
    proposed_item: "Client will not send photos",
  };

  const unedited = applyScopeFindingApproval({
    briefFields,
    deliverables,
    originalBriefFields: briefFields,
    finding,
    finalLabel: "Client will not send photos",
    markAsTbc: false,
    wasEdited: false,
  });

  // Replaced in place — still exactly 2 deliverables (no old Confirmed duplicate left behind!)
  assert.equal(unedited.deliverables.length, 2);
  assert.equal(unedited.deliverables[0].title, "Build a website for the client's bakery business");

  const replaced = unedited.deliverables[1];
  assert.equal(replaced.id, "del-3");
  assert.equal(replaced.title, "Client will not send photos");
  assert.equal(replaced.origin, "scope_change");
  assert.equal(replaced.earlier_quote, "I'll send photos");
  assert.equal(replaced.later_quote, "I won't send photos.");
  assert.equal(replaced.evidence_quote, null);
  assert.equal(replaced.checked, false);

  const updatedField = unedited.briefFields.find((f) => f.key === "content_media");
  assert.equal(updatedField.value, "Client will not send photos");
  assert.equal(updatedField.origin, "scope_change");
  assert.equal(updatedField.earlier_quote, "I'll send photos");
  assert.equal(updatedField.later_quote, "I won't send photos.");
  assert.equal(updatedField.evidence_quote, null);

  // If the user edits the proposed label before approving, origin becomes "user" ("Entered by you")
  const edited = applyScopeFindingApproval({
    briefFields,
    deliverables,
    originalBriefFields: briefFields,
    finding,
    finalLabel: "Builder sources stock photos",
    markAsTbc: false,
    wasEdited: true,
  });
  assert.equal(edited.deliverables[1].origin, "user");
  assert.equal(edited.deliverables[1].title, "Builder sources stock photos");
  assert.equal(edited.briefFields.find((f) => f.key === "content_media").origin, "user");
});

test("unconfirmed question never overwrites a confirmed payment or ordering choice", () => {
  const briefFields = [
    {
      key: "payment",
      label: "Payments & Checkout",
      value: "Pay on collection or delivery (no online payment gateway in v1)",
      display_value: "Pay on collection or delivery (no online payment gateway in v1)",
      origin: "client_choice",
      owner: "Client",
      evidence_quote: null,
      client_said_quote: null,
      client_choice_label: "Pay on collection / delivery",
    },
  ];
  const deliverables = [
    {
      id: "choice-payment",
      title: "Pay on collection or delivery (no online payment gateway in v1)",
      category: "Payments & Checkout",
      owner: "Client",
      origin: "client_choice",
      evidence_quote: null,
      client_said_quote: null,
      client_choice_label: "Pay on collection / delivery",
      checked: false,
    },
  ];
  const finding = {
    id: "sg-sample-2",
    classification: "new_work",
    followup_quote: "Can we also pay online?",
    matched_agreed_id: null,
    category: "payment",
    category_label: "Payments & Checkout",
    owner: "Client",
    proposed_item: "Online payment",
    is_question: true,
  };

  assert.equal(findConflictingChoiceDeliverable(finding, deliverables).id, "choice-payment");

  const blocked = applyScopeFindingApproval({
    briefFields,
    deliverables,
    finding,
    finalLabel: "Online payment (to be confirmed)",
    markAsTbc: true,
    wasEdited: false,
  });

  assert.equal(blocked.blocked, true);
  assert.equal(blocked.replacedChoiceKey, null);
  assert.equal(blocked.deliverables.length, 1);
  assert.equal(blocked.deliverables[0].origin, "client_choice");
  assert.equal(
    blocked.deliverables[0].title,
    "Pay on collection or delivery (no online payment gateway in v1)"
  );
  assert.equal(blocked.briefFields[0].origin, "client_choice");
});

test("approving conflicting follow-up replaces confirmed payment choice and keeps history (never both)", () => {
  const briefFields = [
    {
      key: "payment",
      label: "Payments & Checkout",
      value: "Pay on collection or delivery (no online payment gateway in v1)",
      display_value: "Pay on collection or delivery (no online payment gateway in v1)",
      origin: "client_choice",
      owner: "Client",
      evidence_quote: null,
      client_said_quote: null,
      client_choice_label: "Pay on collection / delivery",
    },
  ];
  const deliverables = [
    {
      id: "choice-payment",
      title: "Pay on collection or delivery (no online payment gateway in v1)",
      category: "Payments & Checkout",
      owner: "Client",
      origin: "client_choice",
      evidence_quote: null,
      client_said_quote: null,
      client_choice_label: "Pay on collection / delivery",
      checked: true,
    },
  ];
  const finding = {
    id: "sg-sample-2",
    classification: "new_work",
    followup_quote: "Can we also pay online?",
    matched_agreed_id: null,
    category: "payment",
    category_label: "Payments & Checkout",
    owner: "Client",
    proposed_item: "Online payment",
    is_question: true,
  };

  const replaced = applyScopeFindingApproval({
    briefFields,
    deliverables,
    finding,
    finalLabel: "Online payment",
    markAsTbc: false,
    wasEdited: false,
  });

  assert.equal(replaced.blocked, false);
  assert.equal(replaced.replacedChoiceKey, "payment");
  assert.equal(replaced.deliverables.length, 1);
  assert.equal(replaced.deliverables[0].id, "choice-payment");
  assert.equal(replaced.deliverables[0].title, "Online payment");
  assert.equal(replaced.deliverables[0].origin, "scope_change");
  assert.equal(replaced.deliverables[0].earlier_choice_label, "Pay on collection / delivery");
  assert.equal(replaced.deliverables[0].later_quote, "Can we also pay online?");
  assert.equal(replaced.deliverables[0].checked, false);

  assert.equal(replaced.briefFields[0].value, "Online payment");
  assert.equal(replaced.briefFields[0].origin, "scope_change");
  assert.equal(replaced.briefFields[0].earlier_choice_label, "Pay on collection / delivery");
  assert.equal(replaced.briefFields[0].later_quote, "Can we also pay online?");
  assert.match(replaced.warning, /Replaced earlier choice/);
});

test("conflict protection also works for Website layout and Updates after launch previews", () => {
  const deliverables = [
    {
      id: "choice-pages_structure",
      title: "Website layout: One scrolling page",
      category: "Pages & Structure",
      owner: "Both",
      origin: "client_choice",
      client_choice_label: "One scrolling page",
    },
    {
      id: "choice-maintenance_handover",
      title: "Updates after launch: Builder makes requested changes",
      category: "Updates & Handover",
      owner: "Both",
      origin: "client_choice",
      client_choice_label: "Builder makes changes",
    },
  ];

  const layoutFinding = {
    id: "sg-layout",
    classification: "new_work",
    followup_quote: "Actually can we have several pages?",
    category: "pages_structure",
    category_label: "Pages & Structure",
    owner: "Both",
    proposed_item: "Several pages",
  };
  assert.equal(
    findConflictingChoiceDeliverable(layoutFinding, deliverables)?.id,
    "choice-pages_structure"
  );

  const updatesFinding = {
    id: "sg-updates",
    classification: "contradiction",
    followup_quote: "I want to edit the site myself after launch.",
    category: "maintenance_handover",
    category_label: "Updates & Handover",
    owner: "Both",
    proposed_item: "Client edits site directly",
  };
  assert.equal(
    findConflictingChoiceDeliverable(updatesFinding, deliverables)?.id,
    "choice-maintenance_handover"
  );
});
