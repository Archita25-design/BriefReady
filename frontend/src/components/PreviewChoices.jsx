import React, { useState } from "react";
import {
  ClipboardList,
  CreditCard,
  FileText,
  Layers,
  MessageSquare,
  Pencil,
  RotateCcw,
  ShoppingCart,
  Store,
} from "lucide-react";
import StatusBadge from "./StatusBadge.jsx";

const DECISIONS = [
  {
    key: "core_features",
    title: "How should customers order or enquire?",
    subtitle: "Compare both options visually. Pick one, describe something else, or choose Not sure.",
    owner: "Both",
    options: [
      {
        id: "enquiry_form",
        label: "Enquiry form",
        summary: "Customer sends a request message; you reply to confirm price and date.",
        briefValue: "Ordering via enquiry form (builder builds form; client replies to confirm orders)",
        tradeoffs: [
          "Faster and simpler to build",
          "Good for custom orders, quotes, or appointments",
          "Requires manual reply for each order",
        ],
        mockup: "enquiry",
      },
      {
        id: "cart_checkout",
        label: "Cart and checkout",
        summary: "Customer picks fixed items, sets quantities, and places an order directly.",
        briefValue: "Ordering via shopping cart and checkout flow with item quantities",
        tradeoffs: [
          "Self-serve ordering without back-and-forth",
          "Needs fixed prices, product list, and stock rules",
          "More build, testing, and maintenance effort",
        ],
        mockup: "cart",
      },
    ],
  },
  {
    key: "payment",
    title: "How should customers pay?",
    subtitle: "Choose whether money is taken on the website or offline at collection/delivery.",
    owner: "Client",
    options: [
      {
        id: "pay_online",
        label: "Pay online",
        summary: "Customers pay by card, UPI, or wallet when placing the order.",
        briefValue: "Online payment during checkout (requires payment gateway setup)",
        tradeoffs: [
          "Orders are paid before work starts",
          "Needs gateway account, fees, and compliance setup",
          "Needs refund and cancellation policy",
        ],
        mockup: "online",
      },
      {
        id: "pay_on_collection",
        label: "Pay on collection / delivery",
        summary: "Order is placed on the site; payment happens in person or on delivery.",
        briefValue: "Pay on collection or delivery (no online payment gateway in v1)",
        tradeoffs: [
          "No gateway setup or transaction fees",
          "Faster to launch first version",
          "Higher chance of unpaid no-shows",
        ],
        mockup: "collection",
      },
    ],
  },
  {
    key: "pages_structure",
    title: "What website layout do you want?",
    subtitle: "Compare a single scrolling page with a multi-page site.",
    owner: "Both",
    options: [
      {
        id: "one_scrolling_page",
        label: "One scrolling page",
        summary: "All sections (Home, Services, About, Contact) live on one vertical page.",
        briefValue: "Website layout: One scrolling page",
        tradeoffs: [
          "Simple, fast for visitors on mobile",
          "Quicker to design and build",
          "Tighter space when content grows large",
        ],
        mockup: "onepage",
      },
      {
        id: "several_pages",
        label: "Several pages",
        summary: "Separate linked pages with a navigation bar (e.g., Home, Menu, About, Contact).",
        briefValue: "Website layout: Several pages",
        tradeoffs: [
          "Clear space for detailed services, menus, or FAQs",
          "Easier to grow and organise over time",
          "Needs content planned for each page",
        ],
        mockup: "multipage",
      },
    ],
  },
  {
    key: "maintenance_handover",
    title: "How should updates work after launch?",
    subtitle: "Decide who edits text, prices, or photos once the website is live.",
    owner: "Both",
    options: [
      {
        id: "self_edit",
        label: "I edit it myself",
        summary: "You get a simple editor/CMS to change text, prices, and photos whenever you like.",
        briefValue: "Updates after launch: Client edits content directly",
        tradeoffs: [
          "No waiting to make small content updates",
          "Requires setting up an editor/CMS and brief handover",
          "Client manages backups/formatting inside the editor",
        ],
        mockup: "selfedit",
      },
      {
        id: "builder_updates",
        label: "Builder makes changes",
        summary: "You send updates by message; the builder applies changes to the live site.",
        briefValue: "Updates after launch: Builder makes requested changes",
        tradeoffs: [
          "Simpler initial build with no editor panel needed",
          "Consistent layout and formatting preserved",
          "Updates depend on agreed support terms and turnaround",
        ],
        mockup: "builderupdates",
      },
    ],
  },
];

function PreviewMockup({ kind }) {
  if (kind === "enquiry") {
    return (
      <div
        aria-hidden="true"
        className="rounded-lg border border-stone-200 bg-white p-3 text-[11px] text-stone-600 shadow-xs"
      >
        <div className="mb-2 flex items-center gap-1.5 font-semibold text-stone-800">
          <ClipboardList className="h-3.5 w-3.5 text-teal-700" />
          <span>Request an order</span>
        </div>
        <div className="space-y-1.5">
          <div className="rounded border border-stone-200 bg-stone-50 px-2 py-1">What would you like?</div>
          <div className="rounded border border-stone-200 bg-stone-50 px-2 py-1">Preferred date</div>
          <div className="w-fit rounded bg-stone-900 px-2.5 py-1 font-medium text-white">
            Send enquiry
          </div>
        </div>
      </div>
    );
  }

  if (kind === "cart") {
    return (
      <div
        aria-hidden="true"
        className="rounded-lg border border-stone-200 bg-white p-3 text-[11px] text-stone-600 shadow-xs"
      >
        <div className="mb-2 flex items-center justify-between font-semibold text-stone-800">
          <span className="inline-flex items-center gap-1.5">
            <ShoppingCart className="h-3.5 w-3.5 text-teal-700" />
            <span>Your cart (2)</span>
          </span>
          <span className="text-stone-900">Subtotal</span>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between rounded border border-stone-200 bg-stone-50 px-2 py-1">
            <span>Item A</span>
            <span className="font-mono text-stone-700">− 1 +</span>
          </div>
          <div className="flex items-center justify-between rounded border border-stone-200 bg-stone-50 px-2 py-1">
            <span>Item B</span>
            <span className="font-mono text-stone-700">− 1 +</span>
          </div>
          <div className="w-fit rounded bg-stone-900 px-2.5 py-1 font-medium text-white">
            Place order
          </div>
        </div>
      </div>
    );
  }

  if (kind === "online") {
    return (
      <div
        aria-hidden="true"
        className="rounded-lg border border-stone-200 bg-white p-3 text-[11px] text-stone-600 shadow-xs"
      >
        <div className="mb-2 flex items-center gap-1.5 font-semibold text-stone-800">
          <CreditCard className="h-3.5 w-3.5 text-teal-700" />
          <span>Online checkout</span>
        </div>
        <div className="space-y-1.5">
          <div className="flex gap-1.5">
            <span className="rounded border border-stone-300 bg-stone-50 px-2 py-0.5 font-medium text-stone-700">
              Card
            </span>
            <span className="rounded border border-stone-300 bg-stone-50 px-2 py-0.5 font-medium text-stone-700">
              UPI / Wallet
            </span>
          </div>
          <div className="rounded border border-stone-200 bg-stone-50 px-2 py-1">
            Order summary · Paid before delivery
          </div>
          <div className="w-fit rounded bg-stone-900 px-2.5 py-1 font-medium text-white">
            Pay now
          </div>
        </div>
      </div>
    );
  }

  if (kind === "onepage") {
    return (
      <div
        aria-hidden="true"
        className="rounded-lg border border-stone-200 bg-white p-3 text-[11px] text-stone-600 shadow-xs"
      >
        <div className="mb-2 flex items-center gap-1.5 font-semibold text-stone-800">
          <FileText className="h-3.5 w-3.5 text-teal-700" />
          <span>Single scrolling page</span>
        </div>
        <div className="space-y-1">
          <div className="rounded border border-stone-200 bg-stone-50 px-2 py-0.5">Hero / Intro</div>
          <div className="rounded border border-stone-200 bg-stone-50 px-2 py-0.5">Services ↓</div>
          <div className="rounded border border-stone-200 bg-stone-50 px-2 py-0.5">About ↓ Contact</div>
        </div>
      </div>
    );
  }

  if (kind === "multipage") {
    return (
      <div
        aria-hidden="true"
        className="rounded-lg border border-stone-200 bg-white p-3 text-[11px] text-stone-600 shadow-xs"
      >
        <div className="mb-2 flex items-center gap-1.5 font-semibold text-stone-800">
          <Layers className="h-3.5 w-3.5 text-teal-700" />
          <span>Multiple pages</span>
        </div>
        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-1">
            <span className="rounded bg-stone-900 px-1.5 py-0.5 font-medium text-white">Home</span>
            <span className="rounded border border-stone-200 bg-stone-50 px-1.5 py-0.5">Menu</span>
            <span className="rounded border border-stone-200 bg-stone-50 px-1.5 py-0.5">About</span>
            <span className="rounded border border-stone-200 bg-stone-50 px-1.5 py-0.5">Contact</span>
          </div>
          <div className="rounded border border-stone-200 bg-stone-50 px-2 py-1">
            Separate URL for each section
          </div>
        </div>
      </div>
    );
  }

  if (kind === "selfedit") {
    return (
      <div
        aria-hidden="true"
        className="rounded-lg border border-stone-200 bg-white p-3 text-[11px] text-stone-600 shadow-xs"
      >
        <div className="mb-2 flex items-center gap-1.5 font-semibold text-stone-800">
          <Pencil className="h-3.5 w-3.5 text-teal-700" />
          <span>Simple editor dashboard</span>
        </div>
        <div className="space-y-1.5">
          <div className="rounded border border-stone-200 bg-stone-50 px-2 py-1">
            Edit prices · Swap photos
          </div>
          <div className="w-fit rounded bg-stone-900 px-2.5 py-1 font-medium text-white">
            Publish change
          </div>
        </div>
      </div>
    );
  }

  if (kind === "builderupdates") {
    return (
      <div
        aria-hidden="true"
        className="rounded-lg border border-stone-200 bg-white p-3 text-[11px] text-stone-600 shadow-xs"
      >
        <div className="mb-2 flex items-center gap-1.5 font-semibold text-stone-800">
          <MessageSquare className="h-3.5 w-3.5 text-teal-700" />
          <span>Builder-managed updates</span>
        </div>
        <div className="space-y-1.5">
          <div className="rounded border border-stone-200 bg-stone-50 px-2 py-1">
            &ldquo;Please update opening hours&rdquo;
          </div>
          <div className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-900">
            Updated &amp; live
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="rounded-lg border border-stone-200 bg-white p-3 text-[11px] text-stone-600 shadow-xs"
    >
      <div className="mb-2 flex items-center gap-1.5 font-semibold text-stone-800">
        <Store className="h-3.5 w-3.5 text-teal-700" />
        <span>Order confirmed</span>
      </div>
      <div className="space-y-1.5">
        <div className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-900">
          No card details needed online
        </div>
        <div className="rounded border border-stone-200 bg-stone-50 px-2 py-1">
          Pay by cash or QR at collection / delivery
        </div>
      </div>
    </div>
  );
}

export default function PreviewChoices({
  choices,
  onSaveChoice,
  onClearChoice,
}) {
  const [draftOther, setDraftOther] = useState({
    core_features: choices?.core_features?.optionId === "something_else" ? choices.core_features.customText || "" : "",
    payment: choices?.payment?.optionId === "something_else" ? choices.payment.customText || "" : "",
    pages_structure: choices?.pages_structure?.optionId === "something_else" ? choices.pages_structure.customText || "" : "",
    maintenance_handover: choices?.maintenance_handover?.optionId === "something_else" ? choices.maintenance_handover.customText || "" : "",
  });
  const [otherOpen, setOtherOpen] = useState({
    core_features: choices?.core_features?.optionId === "something_else",
    payment: choices?.payment?.optionId === "something_else",
    pages_structure: choices?.pages_structure?.optionId === "something_else",
    maintenance_handover: choices?.maintenance_handover?.optionId === "something_else",
  });
  const [validationMsg, setValidationMsg] = useState({});

  const handleSelectOption = (decision, opt) => {
    setValidationMsg((prev) => ({ ...prev, [decision.key]: "" }));
    setOtherOpen((prev) => ({ ...prev, [decision.key]: false }));
    onSaveChoice(decision.key, {
      decisionTitle: decision.title,
      optionId: opt.id,
      optionLabel: opt.label,
      customText: "",
      status: "confirmed_by_client_choice",
      briefValue: opt.briefValue,
      owner: decision.owner,
    });
  };

  const handleSelectNotSure = (decision) => {
    setValidationMsg((prev) => ({ ...prev, [decision.key]: "" }));
    setOtherOpen((prev) => ({ ...prev, [decision.key]: false }));
    onSaveChoice(decision.key, {
      decisionTitle: decision.title,
      optionId: "not_sure",
      optionLabel: "Not sure",
      customText: "",
      status: "not_sure",
      briefValue: "",
      owner: decision.owner,
    });
  };

  const handleSaveSomethingElse = (e, decision) => {
    e.preventDefault();
    const cleaned = (draftOther[decision.key] || "").trim();
    if (!cleaned) {
      setValidationMsg((prev) => ({
        ...prev,
        [decision.key]: "Please describe your preferred option before saving.",
      }));
      return;
    }
    setValidationMsg((prev) => ({ ...prev, [decision.key]: "" }));
    onSaveChoice(decision.key, {
      decisionTitle: decision.title,
      optionId: "something_else",
      optionLabel: "Something else",
      customText: cleaned,
      status: "confirmed_by_client_choice",
      briefValue: cleaned,
      owner: decision.owner,
    });
  };

  return (
    <section
      aria-labelledby="previews-heading"
      className="rounded-2xl border border-[#e6e2d8] bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2
            id="previews-heading"
            className="font-serif text-xl font-semibold tracking-tight text-stone-900"
          >
            5. Visual Choice Previews (Show, Don&apos;t Ask)
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Show these 4 side-by-side previews to the client. Saved picks are marked{" "}
            <strong className="font-semibold text-stone-800">
              &ldquo;Confirmed by client choice&rdquo;
            </strong>
            ; choosing &ldquo;Not sure&rdquo; keeps the brief field open.
          </p>
        </div>
        <StatusBadge variant="open">4 decisions</StatusBadge>
      </div>

      <div className="mt-5 space-y-6">
        {DECISIONS.map((decision) => {
          const saved = choices?.[decision.key] || null;
          const isOtherOpen = Boolean(otherOpen[decision.key]);

          return (
            <div
              key={decision.key}
              className="rounded-xl border border-stone-200 bg-[#fcfbf9] p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-stone-900">{decision.title}</h3>
                  <p className="mt-0.5 text-xs text-stone-600">{decision.subtitle}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {saved?.status === "confirmed_by_client_choice" && (
                    <StatusBadge variant="client_choice">
                      Confirmed by client choice
                    </StatusBadge>
                  )}
                  {saved?.status === "not_sure" && (
                    <StatusBadge variant="unclear">Not sure — to be confirmed</StatusBadge>
                  )}
                  {saved && (
                    <button
                      type="button"
                      onClick={() => {
                        setOtherOpen((prev) => ({ ...prev, [decision.key]: false }));
                        setValidationMsg((prev) => ({ ...prev, [decision.key]: "" }));
                        onClearChoice(decision.key);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {decision.options.map((opt) => {
                  const selected = saved?.optionId === opt.id;
                  return (
                    <div
                      key={opt.id}
                      className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                        selected
                          ? "border-teal-600 bg-teal-50/40 ring-1 ring-teal-600"
                          : "border-stone-200 bg-white"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-semibold text-stone-900">{opt.label}</h4>
                          {selected && (
                            <span className="text-xs font-semibold text-teal-900">Selected</span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-stone-600">{opt.summary}</p>
                        <div className="mt-3">
                          <PreviewMockup kind={opt.mockup} />
                        </div>
                        <ul className="mt-3 list-disc space-y-0.5 pl-4 text-xs text-stone-700">
                          {opt.tradeoffs.map((t, idx) => (
                            <li key={idx}>{t}</li>
                          ))}
                        </ul>
                      </div>

                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => handleSelectOption(decision, opt)}
                        className={`mt-4 w-full rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                          selected
                            ? "border-teal-700 bg-teal-800 text-white hover:bg-teal-900"
                            : "border-stone-300 bg-stone-50 text-stone-900 hover:bg-stone-100"
                        }`}
                      >
                        {selected ? "Saved as Confirmed by client choice" : `Choose ${opt.label}`}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Neutral escape hatches: Something else & Not sure */}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-expanded={isOtherOpen}
                  aria-pressed={saved?.optionId === "something_else"}
                  onClick={() =>
                    setOtherOpen((prev) => ({
                      ...prev,
                      [decision.key]: !prev[decision.key],
                    }))
                  }
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    saved?.optionId === "something_else"
                      ? "border-teal-700 bg-teal-100 text-teal-950"
                      : "border-stone-300 bg-white text-stone-800 hover:bg-stone-100"
                  }`}
                >
                  Something else
                </button>

                <button
                  type="button"
                  aria-pressed={saved?.optionId === "not_sure"}
                  onClick={() => handleSelectNotSure(decision)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    saved?.optionId === "not_sure"
                      ? "border-amber-700 bg-amber-100 text-amber-950"
                      : "border-stone-300 bg-white text-stone-800 hover:bg-stone-100"
                  }`}
                >
                  Not sure
                </button>

                {saved?.status === "confirmed_by_client_choice" && (
                  <span className="text-xs text-teal-900">
                    Saved: <strong>{saved.optionLabel}</strong>
                    {saved.customText ? ` — "${saved.customText}"` : ""} (Owner: {saved.owner})
                  </span>
                )}
              </div>

              {isOtherOpen && (
                <form
                  onSubmit={(e) => handleSaveSomethingElse(e, decision)}
                  className="mt-3 flex flex-col gap-2 rounded-lg border border-stone-200 bg-white p-3 sm:flex-row sm:items-center"
                >
                  <label htmlFor={`other-input-${decision.key}`} className="sr-only">
                    Describe another option for {decision.title}
                  </label>
                  <input
                    id={`other-input-${decision.key}`}
                    type="text"
                    value={draftOther[decision.key] || ""}
                    onChange={(e) =>
                      setDraftOther((prev) => ({ ...prev, [decision.key]: e.target.value }))
                    }
                    placeholder={
                      decision.key === "core_features"
                        ? "e.g., WhatsApp message or phone booking link"
                        : decision.key === "payment"
                          ? "e.g., 50% advance by bank transfer"
                          : decision.key === "pages_structure"
                            ? "e.g., One home page plus a separate gallery page"
                            : "e.g., Shared spreadsheet sync or monthly retainer"
                    }
                    className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs text-stone-900"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800"
                  >
                    Save choice
                  </button>
                </form>
              )}

              {validationMsg[decision.key] && (
                <p role="alert" className="mt-2 text-xs font-medium text-rose-700">
                  {validationMsg[decision.key]}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
