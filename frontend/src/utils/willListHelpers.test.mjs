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
