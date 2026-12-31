import assert from "node:assert/strict";
import test from "node:test";
import { formatBriefText, formatFullExport } from "./exportText.js";

test("preview choice keeps Client said and Client choice separate without Evidence line", () => {
  const output = formatBriefText({
    result: { is_sample: true, original_text: "Customers should be able to order cakes." },
    briefFields: [
      {
        label: "Core Features & Ordering",
        owner: "Both",
        display_value: "Ordering via enquiry form",
        origin: "client_choice",
        evidence_quote: null,
        client_said_quote: "Customers should be able to order cakes",
        client_choice_label: "Enquiry form",
      },
      {
        label: "Content, Copy & Photos",
        owner: "Client",
        display_value: "Client supplies photos",
        origin: "confirmed",
        evidence_quote: "I'll send photos",
      },
    ],
    deliverables: [
      {
        checked: false,
        title: "Ordering via enquiry form",
        owner: "Both",
        origin: "client_choice",
        evidence_quote: null,
        client_said_quote: "Customers should be able to order cakes",
        client_choice_label: "Enquiry form",
      },
    ],
  });

  assert.match(output, /Client said: Customers should be able to order cakes/);
  assert.match(output, /Client choice: Enquiry form/);
  assert.doesNotMatch(output, /Evidence: "Customers should be able to order cakes"/);
  assert.match(output, /Evidence: "I'll send photos"/);
});

test("preview choice without earlier quote shows only Client choice", () => {
  const output = formatFullExport({
    result: { is_sample: true, original_text: "Bakery site.", unclear: [], missing: [] },
    briefFields: [
      {
        label: "Payments & Checkout",
        owner: "Client",
        display_value: "Online payment during checkout",
        origin: "client_choice",
        evidence_quote: null,
        client_said_quote: null,
        client_choice_label: "Pay online",
      },
    ],
    deliverables: [],
    questions: [],
    questionAnswers: {},
    clientChoices: {
      payment: {
        decisionTitle: "How should customers pay?",
        optionLabel: "Pay online",
        status: "confirmed_by_client_choice",
        owner: "Client",
      },
    },
  });

  assert.match(output, /Client choice: Pay online/);
  assert.doesNotMatch(output, /Client said:/);
  assert.doesNotMatch(output, /Evidence:/);
});

test("contradiction export shows earlier and later quotes with Updated from follow-up label", () => {
  const output = formatBriefText({
    result: { is_sample: true, original_text: "I'll send photos." },
    briefFields: [
      {
        label: "Content, Copy & Photos",
        owner: "Client",
        display_value: "Client will not send photos",
        origin: "scope_change",
        evidence_quote: null,
        earlier_quote: "I'll send photos",
        later_quote: "I won't send photos.",
      },
    ],
    deliverables: [
      {
        checked: false,
        title: "Client will not send photos",
        owner: "Client",
        origin: "scope_change",
        evidence_quote: null,
        earlier_quote: "I'll send photos",
        later_quote: "I won't send photos.",
      },
    ],
  });

  assert.match(output, /\[Updated from follow-up\]/);
  assert.match(output, /Client said earlier: I'll send photos/);
  assert.match(output, /Client said later: I won't send photos\./);
  assert.doesNotMatch(output, /\[Entered by you\]/);
});

test("full export includes Will / Will Not list with approved items only", () => {
  const output = formatFullExport({
    result: { is_sample: true, original_text: "Bakery.", unclear: [], missing: [] },
    briefFields: [],
    deliverables: [
      { title: "Bakery website", owner: "Client", origin: "confirmed" },
      { title: "Online payment (to be confirmed)", owner: "Client", origin: "open" },
      { title: "No cake ordering", owner: "Both", origin: "scope_change" },
    ],
    questions: [],
    questionAnswers: {},
    clientChoices: {},
  });

  assert.match(output, /WILL \/ WILL NOT LIST \(approved items only\):/);
  const willSection = output.split("WILL / WILL NOT LIST")[1] || "";
  assert.match(willSection, /Bakery website/);
  assert.match(willSection, /No cake ordering/);
  assert.doesNotMatch(willSection, /Online payment \(to be confirmed\)/);
});

test("full export includes Proof of Done with owners and excludes TBC and Will Not items", () => {
  const output = formatFullExport({
    result: { is_sample: true, original_text: "Bakery.", unclear: [], missing: [] },
    briefFields: [],
    deliverables: [
      {
        id: "del-1",
        title: "Build a website for the client's bakery business",
        category: "Project Goal & Business",
        owner: "Client",
        origin: "confirmed",
      },
      {
        id: "del-open",
        title: "Live chat (to be confirmed)",
        category: "Core Features & Ordering",
        owner: "Both",
        origin: "open",
      },
      {
        id: "del-no",
        title: "Client will not send photos",
        category: "Content, Copy & Photos",
        owner: "Client",
        origin: "scope_change",
      },
    ],
    questions: [],
    questionAnswers: {},
    clientChoices: {},
    proofDoneChecked: { "pod-del-1": true },
  });

  assert.match(output, /PROOF OF DONE CHECKLIST \(approved inclusions only\):/);
  const podSection = output.split("PROOF OF DONE CHECKLIST")[1] || "";
  assert.match(podSection, /\[x\] .* \(Owner: Client\)/);
  assert.doesNotMatch(podSection, /Live chat/i);
  assert.doesNotMatch(podSection, /will not send photos/i);
});
