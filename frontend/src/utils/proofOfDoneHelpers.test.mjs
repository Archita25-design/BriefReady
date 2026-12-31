import assert from "node:assert/strict";
import test from "node:test";
import { buildProofOfDoneItems } from "./proofOfDoneHelpers.js";

test("Proof of Done includes approved Will items with owners and excludes TBC and Will Not items", () => {
  const deliverables = [
    {
      id: "del-1",
      title: "Build a website for the client's bakery business",
      category: "Project Goal & Business",
      owner: "Client",
      origin: "confirmed",
    },
    {
      id: "choice-core_features",
      title: "Ordering via enquiry form (builder builds form; client replies to confirm orders)",
      category: "Core Features & Ordering",
      owner: "Both",
      origin: "client_choice",
    },
    {
      id: "choice-payment",
      title: "Online payment",
      category: "Payments & Checkout",
      owner: "Client",
      origin: "scope_change",
    },
    {
      id: "sg-open",
      title: "Live chat (to be confirmed)",
      category: "Core Features & Ordering",
      owner: "Both",
      origin: "open",
    },
    {
      id: "del-3",
      title: "Client will not send photos",
      category: "Content, Copy & Photos",
      owner: "Client",
      origin: "scope_change",
    },
    {
      id: "del-no-blog",
      title: "No blog",
      category: "Pages & Structure",
      owner: "Both",
      origin: "user",
    },
  ];

  const { items, excludedWillNotCount, excludedOpenCount } = buildProofOfDoneItems(deliverables);
  assert.equal(items.length, 3);
  assert.equal(excludedOpenCount, 1);
  assert.equal(excludedWillNotCount, 2);

  // Every item has a clear acceptance check and an explicit owner
  items.forEach((item) => {
    assert.ok(item.checkText.length > 10);
    assert.ok(["Client", "Builder", "Both"].includes(item.owner));
  });

  assert.equal(items[0].owner, "Client");
  assert.match(items[1].checkText, /enquiry form/i);
  assert.match(items[2].checkText, /online payment/i);

  // Excluded items never appear
  const combined = items.map((i) => `${i.title} ${i.checkText}`).join(" ");
  assert.doesNotMatch(combined, /Live chat/i);
  assert.doesNotMatch(combined, /will not send photos/i);
  assert.doesNotMatch(combined, /No blog/i);
});

test("Proof of Done returns empty list cleanly when only TBC or Will Not items exist", () => {
  const { items, excludedWillNotCount, excludedOpenCount } = buildProofOfDoneItems([
    { id: "a", title: "Online payment (to be confirmed)", owner: "Client", origin: "open" },
    { id: "b", title: "No cake ordering", owner: "Both", origin: "scope_change" },
  ]);
  assert.equal(items.length, 0);
  assert.equal(excludedOpenCount, 1);
  assert.equal(excludedWillNotCount, 1);
});

test("Proof of Done generates clear checks for Website layout and Updates after launch choices", () => {
  const { items } = buildProofOfDoneItems([
    {
      id: "choice-pages_structure",
      title: "Website layout: One scrolling page",
      category: "Pages & Structure",
      owner: "Both",
      origin: "client_choice",
    },
    {
      id: "choice-maintenance_handover",
      title: "Updates after launch: Client edits content directly",
      category: "Updates & Handover",
      owner: "Both",
      origin: "client_choice",
    },
  ]);
  assert.equal(items.length, 2);
  assert.match(items[0].checkText, /one page/i);
  assert.match(items[1].checkText, /test text\/photo edit/i);
});
