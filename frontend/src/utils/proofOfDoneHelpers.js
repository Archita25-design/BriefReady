/**
 * Pure builder for the Proof of Done sign-off checklist.
 *
 * Rules:
 * - Derived strictly from `buildWillWillNotList(deliverables).willItems`, which guarantees:
 *   1. Approved items only (`confirmed`, `client_choice`, `scope_change`, `user`).
 *   2. Zero "To be confirmed" items (`origin === "open"` or TBC wording).
 *   3. Zero "Will not include" items.
 *   4. Only the latest approved version of any replaced item.
 * - Every item includes a concrete acceptance check and an explicit owner.
 */

import { buildWillWillNotList } from "./willListHelpers.js";

function acceptanceCheckFor(item) {
  const title = String(item.title || "").trim();
  const lower = title.toLowerCase();
  const cat = String(item.category || "").toLowerCase();

  if (cat.includes("payment") || lower.includes("pay online") || lower.includes("online payment") || lower.includes("collection")) {
    if (lower.includes("online")) {
      return {
        checkText: "A test online payment completes and shows a confirmation message",
        owner: item.owner || "Client",
      };
    }
    if (lower.includes("collection") || lower.includes("delivery")) {
      return {
        checkText: "Order confirmation clearly states payment is due on collection / delivery",
        owner: item.owner || "Client",
      };
    }
    return {
      checkText: `Payment flow matches the agreement: ${title}`,
      owner: item.owner || "Client",
    };
  }

  if (cat.includes("core features") || lower.includes("order") || lower.includes("enquiry") || lower.includes("cart")) {
    if (lower.includes("enquiry")) {
      return {
        checkText: "A test enquiry form submission reaches the owner with all entered fields",
        owner: item.owner || "Both",
      };
    }
    if (lower.includes("cart")) {
      return {
        checkText: "A test cart order completes with accurate items and quantities",
        owner: item.owner || "Both",
      };
    }
    return {
      checkText: `A test run completes cleanly on mobile and desktop: ${title}`,
      owner: item.owner || "Both",
    };
  }

  if (cat.includes("content") || lower.includes("photo") || lower.includes("image") || lower.includes("copy")) {
    return {
      checkText: "Agreed photos/content are received and displayed clearly on the live site",
      owner: item.owner || "Client",
    };
  }

  if (cat.includes("pages") || lower.includes("gallery") || lower.includes("menu") || lower.includes("page") || lower.includes("layout")) {
    if (lower.includes("one scrolling page")) {
      return {
        checkText: "All agreed sections scroll smoothly on one page across mobile and desktop",
        owner: item.owner || "Both",
      };
    }
    if (lower.includes("several pages")) {
      return {
        checkText: "All agreed pages open from navigation with no broken links on mobile and desktop",
        owner: item.owner || "Both",
      };
    }
    return {
      checkText: `All agreed content loads properly on mobile and desktop: ${title}`,
      owner: item.owner || "Both",
    };
  }

  if (cat.includes("updates") || cat.includes("handover") || lower.includes("edit") || lower.includes("builder makes")) {
    if (lower.includes("client edits") || lower.includes("edit it myself")) {
      return {
        checkText: "Client completes one test text/photo edit using the handover guide",
        owner: item.owner || "Both",
      };
    }
    if (lower.includes("builder makes")) {
      return {
        checkText: "Update request channel and expected turnaround are confirmed",
        owner: item.owner || "Both",
      };
    }
    return {
      checkText: `Post-launch update process confirmed: ${title}`,
      owner: item.owner || "Both",
    };
  }

  if (cat.includes("timeline") || cat.includes("deadline")) {
    return {
      checkText: "Final site link is ready for review by the agreed launch date",
      owner: item.owner || "Both",
    };
  }

  if (cat.includes("visual") || cat.includes("design")) {
    return {
      checkText: "Sample page layout and visual style approved before launch",
      owner: item.owner || "Client",
    };
  }

  if (cat.includes("domain") || cat.includes("hosting")) {
    return {
      checkText: "Live domain resolves cleanly over HTTPS without browser warnings",
      owner: item.owner || "Both",
    };
  }

  if (cat.includes("project goal")) {
    return {
      checkText: "Home page clearly reflects the business goal and primary visitor action",
      owner: item.owner || "Client",
    };
  }

  return {
    checkText: `Reviewed and signed off on the live site: ${title}`,
    owner: item.owner || "Both",
  };
}

/**
 * Returns `{ items, excludedWillNotCount, excludedOpenCount }`.
 */
export function buildProofOfDoneItems(deliverables = []) {
  const { willItems, willNotItems, excludedOpenCount } = buildWillWillNotList(deliverables);

  const items = willItems.map((item) => {
    const { checkText, owner } = acceptanceCheckFor(item);
    return {
      id: `pod-${item.id}`,
      deliverableId: item.id,
      title: item.title,
      category: item.category || "General",
      checkText,
      owner,
      origin: item.origin,
    };
  });

  return {
    items,
    excludedWillNotCount: willNotItems.length,
    excludedOpenCount,
  };
}
