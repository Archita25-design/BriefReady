import React, { useState } from "react";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import StatusBadge from "./StatusBadge.jsx";

function originBadge(origin) {
  if (origin === "confirmed") return <StatusBadge variant="confirmed">Confirmed quote</StatusBadge>;
  if (origin === "client_choice") {
    return <StatusBadge variant="client_choice">Confirmed by client choice</StatusBadge>;
  }
  if (origin === "scope_change") {
    return <StatusBadge variant="scope_change">Updated from follow-up</StatusBadge>;
  }
  if (origin === "user") return <StatusBadge variant="user">Entered by you</StatusBadge>;
  return <StatusBadge variant="open">To be confirmed</StatusBadge>;
}

export default function BriefEditor({
  briefFields,
  deliverables,
  onUpdateBriefField,
  onResetBriefField,
  onToggleDeliverable,
  onAddDeliverable,
  onRemoveDeliverable,
  onUpdateDeliverableTitle,
}) {
  const [newTitle, setNewTitle] = useState("");
  const [newOwner, setNewOwner] = useState("Both");

  const handleAddDeliverable = (e) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    onAddDeliverable(trimmed, newOwner);
    setNewTitle("");
  };

  return (
    <section
      aria-labelledby="brief-heading"
      className="rounded-2xl border border-[#e6e2d8] bg-white p-5 shadow-xs sm:p-6"
    >
      <div>
        <h2
          id="brief-heading"
          className="font-serif text-xl font-semibold tracking-tight text-stone-900"
        >
          3. Editable Brief &amp; Deliverables Checklist
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          Starts strictly from Confirmed quotes. Open fields say &ldquo;To be confirmed&rdquo;, and
          anything you type is labelled &ldquo;Entered by you&rdquo;.
        </p>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-5">
        {/* Editable brief fields */}
        <div className="space-y-3 lg:col-span-3">
          <h3 className="text-sm font-semibold text-stone-900">Project brief fields</h3>
          <div className="space-y-2.5">
            {briefFields.map((field) => {
              const inputId = `brief-field-${field.key}`;
              return (
                <div
                  key={field.key}
                  className="rounded-xl border border-stone-200 bg-[#fcfbf9] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={inputId}
                      className="text-sm font-semibold text-stone-900"
                    >
                      {field.label}
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {originBadge(field.origin)}
                      <span className="text-xs text-stone-500">Owner: {field.owner}</span>
                      {(field.origin === "user" ||
                        field.origin === "client_choice" ||
                        field.origin === "scope_change") && (
                        <button
                          type="button"
                          onClick={() => onResetBriefField(field.key)}
                          title="Reset field to original evidence state"
                          className="inline-flex items-center gap-1 rounded border border-stone-300 bg-white px-2 py-0.5 text-xs text-stone-700 hover:bg-stone-100"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    id={inputId}
                    type="text"
                    value={field.value ?? ""}
                    placeholder="To be confirmed"
                    onChange={(e) => onUpdateBriefField(field.key, e.target.value)}
                    className="mt-2 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:italic placeholder:text-stone-500"
                  />
                  {field.origin === "client_choice" ? (
                    <div className="mt-1.5 space-y-0.5 text-xs text-stone-700">
                      {field.client_said_quote && (
                        <p>
                          <strong className="font-semibold text-stone-800">Client said:</strong>{" "}
                          {field.client_said_quote}
                        </p>
                      )}
                      {field.client_choice_label && (
                        <p>
                          <strong className="font-semibold text-teal-900">Client choice:</strong>{" "}
                          {field.client_choice_label}
                        </p>
                      )}
                    </div>
                  ) : field.earlier_choice_label || field.earlier_quote || field.later_quote ? (
                    <div className="mt-1.5 space-y-0.5 text-xs text-stone-700">
                      {field.earlier_choice_label && (
                        <p>
                          <strong className="font-semibold text-teal-900">
                            Earlier choice:
                          </strong>{" "}
                          {field.earlier_choice_label}
                        </p>
                      )}
                      {field.earlier_quote && (
                        <p>
                          <strong className="font-semibold text-stone-800">
                            Client said earlier:
                          </strong>{" "}
                          {field.earlier_quote}
                        </p>
                      )}
                      {field.later_quote && (
                        <p>
                          <strong className="font-semibold text-sky-900">
                            Client said later:
                          </strong>{" "}
                          {field.later_quote}
                        </p>
                      )}
                    </div>
                  ) : (
                    field.evidence_quote && (
                      <p className="mt-1.5 text-xs text-stone-600">
                        Evidence quote: &ldquo;{field.evidence_quote}&rdquo;
                      </p>
                    )
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Deliverables checklist */}
        <div className="space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-stone-900">Deliverables checklist</h3>
            <span className="text-xs text-stone-600">
              {deliverables.filter((d) => d.checked).length} / {deliverables.length} done
            </span>
          </div>

          <div className="space-y-2">
            {deliverables.length === 0 ? (
              <p className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-600">
                No confirmed deliverables yet. Add one below or confirm open client questions first.
              </p>
            ) : (
              deliverables.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-stone-200 bg-[#fcfbf9] p-3"
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      id={`del-check-${item.id}`}
                      type="checkbox"
                      checked={item.checked}
                      onChange={() => onToggleDeliverable(item.id)}
                      className="mt-1 h-4 w-4 rounded border-stone-300 accent-teal-700"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <label htmlFor={`del-text-${item.id}`} className="sr-only">
                        Deliverable title
                      </label>
                      <input
                        id={`del-text-${item.id}`}
                        type="text"
                        value={item.title}
                        onChange={(e) => onUpdateDeliverableTitle(item.id, e.target.value)}
                        className={`w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-sm font-medium hover:border-stone-300 focus:border-stone-400 focus:bg-white ${
                          item.checked ? "text-stone-500 line-through" : "text-stone-900"
                        }`}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        {originBadge(item.origin)}
                        <span className="text-xs text-stone-500">Owner: {item.owner}</span>
                      </div>
                      {item.origin === "client_choice" ? (
                        <div className="space-y-0.5 text-xs text-stone-700">
                          {item.client_said_quote && (
                            <p>
                              <strong className="font-semibold text-stone-800">Client said:</strong>{" "}
                              {item.client_said_quote}
                            </p>
                          )}
                          {item.client_choice_label && (
                            <p>
                              <strong className="font-semibold text-teal-900">Client choice:</strong>{" "}
                              {item.client_choice_label}
                            </p>
                          )}
                        </div>
                      ) : item.earlier_choice_label || item.earlier_quote || item.later_quote ? (
                        <div className="space-y-0.5 text-xs text-stone-700">
                          {item.earlier_choice_label && (
                            <p>
                              <strong className="font-semibold text-teal-900">
                                Earlier choice:
                              </strong>{" "}
                              {item.earlier_choice_label}
                            </p>
                          )}
                          {item.earlier_quote && (
                            <p>
                              <strong className="font-semibold text-stone-800">
                                Client said earlier:
                              </strong>{" "}
                              {item.earlier_quote}
                            </p>
                          )}
                          {item.later_quote && (
                            <p>
                              <strong className="font-semibold text-sky-900">
                                Client said later:
                              </strong>{" "}
                              {item.later_quote}
                            </p>
                          )}
                        </div>
                      ) : (
                        item.evidence_quote && (
                          <p className="text-xs text-stone-600">
                            Quote: &ldquo;{item.evidence_quote}&rdquo;
                          </p>
                        )
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveDeliverable(item.id)}
                      aria-label={`Remove deliverable: ${item.title}`}
                      className="rounded p-1 text-stone-400 transition hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleAddDeliverable}
            className="space-y-2 rounded-xl border border-dashed border-stone-300 bg-stone-50/70 p-3.5"
          >
            <p className="text-xs font-semibold text-stone-700">
              Add custom deliverable (labelled &ldquo;Entered by you&rdquo;)
            </p>
            <label htmlFor="new-deliverable-input" className="sr-only">
              New deliverable description
            </label>
            <input
              id="new-deliverable-input"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., Mobile-friendly contact page"
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
            />
            <div className="flex items-center gap-2">
              <label htmlFor="new-deliverable-owner" className="sr-only">
                Owner
              </label>
              <select
                id="new-deliverable-owner"
                value={newOwner}
                onChange={(e) => setNewOwner(e.target.value)}
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-800"
              >
                <option value="Builder">Builder</option>
                <option value="Client">Client</option>
                <option value="Both">Both</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-stone-800"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add item
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
