import assert from "node:assert/strict";
import test from "node:test";
import { applyScopeFindingApproval } from "./scopeGuardHelpers.js";
import { buildWillWillNotList, isExclusionStatement } from "./willListHelpers.js";

test("excludes To be confirmed items (origin open or TBC text) from both lists", () => {
  const deliverables = [
    {
      id: "d1",
      title: "Build a website for my bakery",
      owner: "Client",
      origin: "confirmed",
    },
    {
      id: "d2",
      title: "Online payment (to be confirmed)",
      owner: "Client",
      origin: "open",
    },
    {
      id: "d3",
      title: "Live chat (to be confirmed)",
      owner: "Both",
      origin: "user", // safety net: even if origin was user, TBC text must not appear
    },
    {
      id: "d4",
      title: "To be confirmed",
      owner: "Client",
      origin: "open",
    },
    {
      id: "d5",
      title: "No blog in v1",
      owner: "Both",
      origin: "user",
    },
  ];

  const { willItems, willNotItems, excludedOpenCount } = buildWillWillNotList(deliverables);
  assert.deepEqual(willItems.map((i) => i.id), ["d1"]);
  assert.deepEqual(willNotItems.map((i) => i.id), ["d5"]);
  assert.equal(excludedOpenCount, 3);
});

test("replaced contradiction shows only latest approved version in Will Not", () => {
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
    },
    {
      id: "del-3",
      title: "Client will supply photos for the website",
      category: "Content, Copy & Photos",
      owner: "Client",
      evidence_quote: "I'll send photos",
      origin: "confirmed",
    },
  ];

  const updated = applyScopeFindingApproval({
    briefFields,
    deliverables,
    originalBriefFields: briefFields,
    finding: {
      id: "sg-3",
      classification: "contradiction",
      followup_quote: "I won't send photos.",
      matched_agreed_id: "content_media",
      matched_agreed_label: "Content, Copy & Photos",
      category: "content_media",
      category_label: "Content, Copy & Photos",
      owner: "Client",
      proposed_item: "Client will not send photos",
    },
    finalLabel: "Client will not send photos",
    markAsTbc: false,
    wasEdited: false,
  });

  const { willItems, willNotItems } = buildWillWillNotList(updated.deliverables);
  assert.deepEqual(willItems.map((i) => i.title), ["Build a website for the client's bakery business"]);
  assert.deepEqual(willNotItems.map((i) => i.title), ["Client will not send photos"]);
  assert.equal(willNotItems[0].origin, "scope_change");
  assert.equal(willNotItems[0].earlier_quote, "I'll send photos");
  assert.equal(willNotItems[0].later_quote, "I won't send photos.");
});

test("parenthetical exclusions do not misclassify positive Will items", () => {
  assert.equal(
    isExclusionStatement("Pay on collection or delivery (no online payment gateway in v1)"),
    false
  );
  assert.equal(isExclusionStatement("No cake ordering"), true);
  assert.equal(isExclusionStatement("Client will not send photos"), true);
  assert.equal(isExclusionStatement("Ordering via enquiry form"), false);
  assert.equal(isExclusionStatement("Excluded: blog section"), true);
});

test("contradiction labelled 'Remove cake ordering feature' uses negated quote/finding data across Will, Proof of Done, and export", async () => {
  const { buildProofOfDoneItems } = await import("./proofOfDoneHelpers.js");
  const { formatFullExport } = await import("./exportText.js");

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
      key: "core_features",
      label: "Core Features & Ordering",
      value: "Allow customers to place cake orders on the website",
      display_value: "Allow customers to place cake orders on the website",
      origin: "confirmed",
      owner: "Both",
      evidence_quote: "Customers should be able to order cakes",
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
    },
    {
      id: "del-2",
      title: "Allow customers to place cake orders on the website",
      category: "Core Features & Ordering",
      owner: "Both",
      evidence_quote: "Customers should be able to order cakes",
      origin: "confirmed",
    },
  ];

  // User approves contradiction with label "Remove cake ordering feature" (no negation word in label!)
  const updated = applyScopeFindingApproval({
    briefFields,
    deliverables,
    originalBriefFields: briefFields,
    finding: {
      id: "sg-2",
      classification: "contradiction",
      followup_quote: "Actually, customers should not order cakes on the website.",
      matched_agreed_id: "core_features",
      matched_agreed_label: "Core Features & Ordering",
      category: "core_features",
      category_label: "Core Features & Ordering",
      owner: "Both",
      proposed_item: "Remove cake ordering feature",
      is_exclusion: true,
    },
    finalLabel: "Remove cake ordering feature",
    markAsTbc: false,
    wasEdited: true,
  });

  // Stored directly on item data
  const replaced = updated.deliverables.find((d) => d.id === "del-2");
  assert.equal(replaced.is_exclusion, true);
  assert.equal(updated.briefFields.find((f) => f.key === "core_features").is_exclusion, true);

  // Will / Will Not list
  const { willItems, willNotItems } = buildWillWillNotList(updated.deliverables);
  assert.deepEqual(willItems.map((i) => i.title), ["Build a website for the client's bakery business"]);
  assert.deepEqual(willNotItems.map((i) => i.title), ["Remove cake ordering feature"]);

  // Proof of Done excludes it
  const pod = buildProofOfDoneItems(updated.deliverables);
  assert.equal(pod.items.length, 1);
  assert.doesNotMatch(pod.items[0].title, /Remove cake ordering/i);
  assert.equal(pod.excludedWillNotCount, 1);

  // Export puts it under Will not include and NOT under Will include or Proof of Done
  const exported = formatFullExport({
    result: { is_sample: true, original_text: "Bakery.", unclear: [], missing: [] },
    briefFields: updated.briefFields,
    deliverables: updated.deliverables,
    questions: [],
    questionAnswers: {},
    clientChoices: {},
    proofDoneChecked: {},
  });
  const willNotPart = exported.split("Will not include:")[1]?.split("PROOF OF DONE")[0] || "";
  const willIncludePart = exported.split("Will include:")[1]?.split("Will not include:")[0] || "";
  const podPart = exported.split("PROOF OF DONE CHECKLIST")[1] || "";
  assert.match(willNotPart, /Remove cake ordering feature/);
  assert.doesNotMatch(willIncludePart, /Remove cake ordering feature/);
  assert.doesNotMatch(podPart, /Remove cake ordering feature/);

  // Legacy fallback: even without `is_exclusion` flag, negated `later_quote` routes to Will Not
  const legacy = buildWillWillNotList([
    {
      id: "legacy-1",
      title: "Remove cake ordering feature",
      owner: "Both",
      origin: "user",
      later_quote: "Actually, customers should not order cakes on the website.",
    },
  ]);
  assert.equal(legacy.willItems.length, 0);
  assert.equal(legacy.willNotItems.length, 1);
});

test("non-negated replacement contradiction stays under Will include", () => {
  const { willItems, willNotItems } = buildWillWillNotList([
    {
      id: "del-pay",
      title: "Pay on collection",
      owner: "Client",
      origin: "scope_change",
      is_exclusion: false,
      later_quote: "Let's switch to paying at pickup instead.",
    },
  ]);
  assert.equal(willItems.length, 1);
  assert.equal(willNotItems.length, 0);
});

test("removal verb is an exclusion only for Contradiction findings; 'Customers can cancel bookings' stays Will include", () => {
  const updated = applyScopeFindingApproval({
    briefFields: [
      {
        key: "core_features",
        label: "Core Features & Ordering",
        value: "Customers should be able to book appointments",
        display_value: "Customers should be able to book appointments",
        origin: "confirmed",
        owner: "Both",
        evidence_quote: "Customers should be able to book appointments",
      },
    ],
    deliverables: [
      {
        id: "del-1",
        title: "Customers should be able to book appointments",
        category: "Core Features & Ordering",
        owner: "Both",
        evidence_quote: "Customers should be able to book appointments",
        origin: "confirmed",
      },
      {
        id: "del-cancel",
        title: "Customers can cancel bookings",
        category: "Core Features & Ordering",
        owner: "Both",
        evidence_quote: "Customers can cancel bookings",
        origin: "confirmed",
      },
    ],
    finding: {
      id: "sg-t20",
      classification: "contradiction",
      followup_quote: "Remove appointment booking.",
      matched_agreed_id: "core_features",
      matched_agreed_label: "Core Features & Ordering",
      category: "core_features",
      category_label: "Core Features & Ordering",
      owner: "Both",
      proposed_item: "Remove appointment booking",
      is_exclusion: false, // Even without backend flag, frontend checks removal contradiction
    },
    finalLabel: "Remove appointment booking",
    markAsTbc: false,
    wasEdited: false,
  });

  const { willItems, willNotItems } = buildWillWillNotList(updated.deliverables);
  assert.deepEqual(willItems.map((i) => i.title), ["Customers can cancel bookings"]);
  assert.deepEqual(willNotItems.map((i) => i.title), ["Remove appointment booking"]);

  // Non-contradiction "new_work" mentioning "cancel" stays in Will include
  const newWorkRes = buildWillWillNotList([
    {
      id: "nw-cancel",
      title: "Customers can cancel bookings",
      owner: "Both",
      origin: "scope_change",
      classification: "new_work",
      later_quote: "Customers can cancel bookings.",
      is_exclusion: false,
    },
  ]);
  assert.equal(newWorkRes.willItems.length, 1);
  assert.equal(newWorkRes.willNotItems.length, 0);
});
