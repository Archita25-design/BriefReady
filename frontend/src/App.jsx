import React, { useEffect, useRef, useState } from "react";
import { FileCheck2, Info, Moon, RotateCcw, Sun } from "lucide-react";
import { analyzeRequest, pingHealth } from "./api/client.js";
import BriefEditor from "./components/BriefEditor.jsx";
import EvidenceView from "./components/EvidenceView.jsx";
import ExportBar from "./components/ExportBar.jsx";
import PreviewChoices from "./components/PreviewChoices.jsx";
import ProofOfDonePanel from "./components/ProofOfDonePanel.jsx";
import QuestionsPanel from "./components/QuestionsPanel.jsx";
import RequestForm from "./components/RequestForm.jsx";
import ScopeGuardPanel from "./components/ScopeGuardPanel.jsx";
import StatusBadge from "./components/StatusBadge.jsx";
import WillList from "./components/WillList.jsx";
import { CACHED_SAMPLE_RESULT, SAMPLE_REQUEST_TEXT } from "./data/sample.js";
import {
  applyScopeFindingApproval,
  PREVIEW_CATEGORY_LABELS,
} from "./utils/scopeGuardHelpers.js";
import {
  clearWorkspaceState,
  loadWorkspaceState,
  saveWorkspaceState,
} from "./utils/storage.js";
import { applyTheme, loadTheme, saveTheme } from "./utils/theme.js";

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export default function App() {
  const initialSaved = useRef(loadWorkspaceState()).current;

  const [requestText, setRequestText] = useState(initialSaved?.requestText || "");
  const [savedUserDraft, setSavedUserDraft] = useState(initialSaved?.savedUserDraft || "");
  const [result, setResult] = useState(initialSaved?.result || null);
  const [briefFields, setBriefFields] = useState(initialSaved?.briefFields || []);
  const [deliverables, setDeliverables] = useState(initialSaved?.deliverables || []);
  const [questionAnswers, setQuestionAnswers] = useState(initialSaved?.questionAnswers || {});
  const [addedSuggestionIds, setAddedSuggestionIds] = useState(
    initialSaved?.addedSuggestionIds || []
  );
  const [clientChoices, setClientChoices] = useState(initialSaved?.clientChoices || {});
  const [scopeState, setScopeState] = useState(
    initialSaved?.scopeState || { followupText: "", result: null, decisions: {} }
  );
  const [proofDoneChecked, setProofDoneChecked] = useState(
    initialSaved?.proofDoneChecked || {}
  );
  const [theme, setTheme] = useState(() => loadTheme());

  const [loading, setLoading] = useState(false);
  const [slowStart, setSlowStart] = useState(false);
  const [error, setError] = useState(null);
  const [serverState, setServerState] = useState("idle"); // idle | waking | ready

  const inFlightRef = useRef(false);
  const abortRef = useRef(null);

  useEffect(() => {
    applyTheme(theme);
    saveTheme(theme);
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  // Persist workspace to localStorage whenever editable data changes
  useEffect(() => {
    saveWorkspaceState({
      requestText,
      savedUserDraft,
      result,
      briefFields,
      deliverables,
      questionAnswers,
      addedSuggestionIds,
      clientChoices,
      scopeState,
      proofDoneChecked,
    });
  }, [
    requestText,
    savedUserDraft,
    result,
    briefFields,
    deliverables,
    questionAnswers,
    addedSuggestionIds,
    clientChoices,
    scopeState,
    proofDoneChecked,
  ]);

  // Subtle server wake-up ping so Render free tier warms up early
  useEffect(() => {
    const controller = new AbortController();
    const slowTimer = window.setTimeout(() => setServerState("waking"), 2000);
    pingHealth(controller.signal)
      .then(() => {
        window.clearTimeout(slowTimer);
        setServerState("ready");
      })
      .catch(() => {
        window.clearTimeout(slowTimer);
        setServerState("idle");
      });
    return () => {
      window.clearTimeout(slowTimer);
      controller.abort();
    };
  }, []);

  const applyNewResult = (data) => {
    setResult(data);
    setBriefFields(clone(data.brief_fields || []));
    setDeliverables(clone(data.deliverables || []));
    setQuestionAnswers({});
    setAddedSuggestionIds([]);
    setClientChoices({});
    setScopeState({ followupText: "", result: null, decisions: {} });
    setProofDoneChecked({});
    setError(null);
  };

  const handleAnalyze = async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setLoading(true);
    setSlowStart(false);
    setError(null);

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    // Never mix old and new data when starting a fresh analysis
    const textToSend = requestText;
    try {
      const data = await analyzeRequest(textToSend, {
        signal: controller.signal,
        onSlowStart: () => setSlowStart(true),
      });
      setServerState("ready");
      setSavedUserDraft("");
      applyNewResult(data);
    } catch (err) {
      if (err.name === "AbortError") return;
      setResult(null);
      setBriefFields([]);
      setDeliverables([]);
      setQuestionAnswers({});
      setAddedSuggestionIds([]);
      setClientChoices({});
      setScopeState({ followupText: "", result: null, decisions: {} });
      setProofDoneChecked({});
      setError({
        message: err.message || "Something went wrong while analysing your request.",
        canUseSample: Boolean(err.canUseSample),
      });
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setSlowStart(false);
    }
  };

  const handleTrySample = () => {
    if (loading) return;
    setSavedUserDraft("");
    setRequestText(SAMPLE_REQUEST_TEXT);
    setError(null);
    // Uses the offline cached sample so it works even if the backend is asleep or offline.
    // Strictly paired with SAMPLE_REQUEST_TEXT (never the user's own text).
    applyNewResult(clone(CACHED_SAMPLE_RESULT));
  };

  const handleOpenCachedSampleFromError = () => {
    // Keep the user's draft separately so we can restore it,
    // and NEVER show the sample result beside the user's own text.
    if (requestText.trim() && requestText.trim() !== SAMPLE_REQUEST_TEXT) {
      setSavedUserDraft(requestText);
    }
    setRequestText(SAMPLE_REQUEST_TEXT);
    applyNewResult(clone(CACHED_SAMPLE_RESULT));
  };

  const handleRestoreUserDraft = () => {
    setRequestText(savedUserDraft);
    setSavedUserDraft("");
    setResult(null);
    setBriefFields([]);
    setDeliverables([]);
    setQuestionAnswers({});
    setAddedSuggestionIds([]);
    setClientChoices({});
    setScopeState({ followupText: "", result: null, decisions: {} });
    setProofDoneChecked({});
    setError(null);
  };

  const handleTextChange = (nextText) => {
    setRequestText(nextText);
    if (error) setError(null);
    // Prevent stale sample result from ever sitting beside different user text
    if (result?.is_sample && nextText.trim() !== SAMPLE_REQUEST_TEXT.trim()) {
      setResult(null);
      setBriefFields([]);
      setDeliverables([]);
      setQuestionAnswers({});
      setAddedSuggestionIds([]);
      setClientChoices({});
      setScopeState({ followupText: "", result: null, decisions: {} });
      setProofDoneChecked({});
    }
  };

  const handleStartOver = () => {
    if (abortRef.current) abortRef.current.abort();
    inFlightRef.current = false;
    setLoading(false);
    setSlowStart(false);
    setError(null);
    setRequestText("");
    setSavedUserDraft("");
    setResult(null);
    setBriefFields([]);
    setDeliverables([]);
    setQuestionAnswers({});
    setAddedSuggestionIds([]);
    setClientChoices({});
    setScopeState({ followupText: "", result: null, decisions: {} });
    setProofDoneChecked({});
    clearWorkspaceState();
  };

  const handleUpdateBriefField = (key, value) => {
    setBriefFields((prev) =>
      prev.map((f) => {
        if (f.key !== key) return f;
        const trimmed = value;
        const hasValue = trimmed.trim().length > 0;
        return {
          ...f,
          value: hasValue ? trimmed : "",
          display_value: hasValue ? trimmed : "To be confirmed",
          origin: hasValue ? "user" : "open",
        };
      })
    );
  };

  const handleResetBriefField = (key) => {
    const original = (result?.brief_fields || []).find((f) => f.key === key);
    if (!original) return;
    setBriefFields((prev) => prev.map((f) => (f.key === key ? clone(original) : f)));
    if (Object.prototype.hasOwnProperty.call(PREVIEW_CATEGORY_LABELS, key)) {
      setClientChoices((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setDeliverables((prev) => prev.filter((d) => d.id !== `choice-${key}`));
    }
  };

  const handleToggleDeliverable = (id) => {
    setDeliverables((prev) =>
      prev.map((d) => (d.id === id ? { ...d, checked: !d.checked } : d))
    );
  };

  const handleUpdateDeliverableTitle = (id, title) => {
    setDeliverables((prev) =>
      prev.map((d) => (d.id === id ? { ...d, title, origin: "user" } : d))
    );
  };

  const handleAddDeliverable = (title, owner) => {
    setDeliverables((prev) => [
      ...prev,
      {
        id: `user-${Date.now()}`,
        title,
        category: "Custom",
        owner,
        evidence_quote: null,
        origin: "user",
        checked: false,
      },
    ]);
  };

  const handleRemoveDeliverable = (id) => {
    setDeliverables((prev) => prev.filter((d) => d.id !== id));
  };

  const handleAddSuggestion = (sug) => {
    if (addedSuggestionIds.includes(sug.id)) return;
    setAddedSuggestionIds((prev) => [...prev, sug.id]);

    setDeliverables((prev) => [
      ...prev,
      {
        id: `sug-del-${sug.id}`,
        title: sug.title,
        category: sug.category_label,
        owner: sug.owner,
        evidence_quote: null,
        origin: "user",
        checked: false,
      },
    ]);

    setBriefFields((prev) =>
      prev.map((f) => {
        if (f.key !== sug.category) return f;
        const addition = `${sug.title} (${sug.detail})`;
        const nextVal = f.value ? `${f.value}; ${addition}` : addition;
        return {
          ...f,
          value: nextVal,
          display_value: nextVal,
          origin: "user",
        };
      })
    );
  };

  const handleUpdateQuestionAnswer = (questionId, nextAnswer) => {
    setQuestionAnswers((prev) => ({
      ...prev,
      [questionId]: nextAnswer,
    }));
  };

  const handleSaveChoice = (decisionKey, choice) => {
    setClientChoices((prev) => ({ ...prev, [decisionKey]: choice }));

    const deliverableId = `choice-${decisionKey}`;
    if (choice.status === "confirmed_by_client_choice") {
      const choiceLabel = choice.customText
        ? `${choice.optionLabel}: ${choice.customText}`
        : choice.optionLabel;
      const originalField = (result?.brief_fields || []).find((f) => f.key === decisionKey);
      const clientSaidQuote = originalField?.evidence_quote || null;

      setBriefFields((prev) =>
        prev.map((f) =>
          f.key === decisionKey
            ? {
                ...f,
                value: choice.briefValue,
                display_value: choice.briefValue,
                origin: "client_choice",
                is_exclusion: false,
                owner: choice.owner || f.owner,
                evidence_quote: null,
                client_said_quote: clientSaidQuote,
                client_choice_label: choiceLabel,
              }
            : f
        )
      );

      setDeliverables((prev) => {
        const entry = {
          id: deliverableId,
          title: choice.briefValue,
          category: PREVIEW_CATEGORY_LABELS[decisionKey] || "General",
          owner: choice.owner || "Both",
          evidence_quote: null,
          client_said_quote: clientSaidQuote,
          client_choice_label: choiceLabel,
          is_exclusion: false,
          origin: "client_choice",
          checked: false,
        };
        const exists = prev.some((d) => d.id === deliverableId);
        return exists
          ? prev.map((d) => (d.id === deliverableId ? { ...entry, checked: d.checked } : d))
          : [...prev, entry];
      });
    } else {
      // "Not sure" must never mark the brief field or deliverables as confirmed
      const original = (result?.brief_fields || []).find((f) => f.key === decisionKey);
      if (original) {
        setBriefFields((prev) =>
          prev.map((f) => (f.key === decisionKey ? clone(original) : f))
        );
      }
      setDeliverables((prev) => prev.filter((d) => d.id !== deliverableId));
    }
  };

  const handleClearChoice = (decisionKey) => {
    setClientChoices((prev) => {
      const next = { ...prev };
      delete next[decisionKey];
      return next;
    });
    const original = (result?.brief_fields || []).find((f) => f.key === decisionKey);
    if (original) {
      setBriefFields((prev) =>
        prev.map((f) => (f.key === decisionKey ? clone(original) : f))
      );
    }
    setDeliverables((prev) => prev.filter((d) => d.id !== `choice-${decisionKey}`));
  };

  const agreedItemsForScopeGuard = briefFields
    .filter((f) => f.origin !== "open" && f.value)
    .map((f) => ({
      id: f.key,
      label: f.label,
      category: f.key,
      text: f.value,
      origin: f.origin,
      evidence_quote: f.client_said_quote || f.evidence_quote || null,
      owner: f.owner,
    }));

  const handleApproveScopeFinding = (finding, { finalLabel, markAsTbc, wasEdited } = {}) => {
    // Only called when the user explicitly clicks Approve on a Scope Guard finding.
    const updated = applyScopeFindingApproval({
      briefFields,
      deliverables,
      originalBriefFields: result?.brief_fields || [],
      finding,
      finalLabel,
      markAsTbc,
      wasEdited,
    });
    if (updated.blocked) {
      return updated;
    }
    setBriefFields(updated.briefFields);
    setDeliverables(updated.deliverables);
    if (updated.replacedChoiceKey) {
      setClientChoices((prev) => {
        if (!prev[updated.replacedChoiceKey]) return prev;
        const next = { ...prev };
        delete next[updated.replacedChoiceKey];
        return next;
      });
    }
    return updated;
  };

  const handleToggleProofDone = (itemId) => {
    setProofDoneChecked((prev) => ({
      ...prev,
      [itemId]: !prev[itemId],
    }));
  };

  const hasSavedData = Boolean(requestText.trim() || result || savedUserDraft.trim());
  const isStaleResult =
    Boolean(result) &&
    !result.is_sample &&
    requestText.trim() !== (result.original_text || "").trim();

  return (
    <div className="min-h-screen bg-[#faf9f6] text-[#18181b]">
      {/* Header */}
      <header className="border-b border-[#e6e2d8] bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-900 text-white">
              <FileCheck2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-serif text-xl font-semibold leading-none text-stone-900">
                BriefReady
              </h1>
              <p className="mt-0.5 text-xs text-stone-600">
                Evidence-first briefs — never guess as fact
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
            <StatusBadge variant="open">Saved in browser only</StatusBadge>
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-pressed={theme === "dark"}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 transition hover:bg-stone-100"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Light mode</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Dark mode</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <RequestForm
          text={requestText}
          onTextChange={handleTextChange}
          onAnalyze={handleAnalyze}
          onTrySample={handleTrySample}
          onStartOver={handleStartOver}
          loading={loading}
          slowStart={slowStart}
          error={error}
          onOpenCachedSample={handleOpenCachedSampleFromError}
          hasSavedData={hasSavedData}
          serverState={serverState}
        />

        {result?.is_sample && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-300 bg-sky-50 px-4 py-3 text-sm text-sky-950"
          >
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
              <p>
                <strong className="font-semibold">Sample result:</strong> Showing the cached example
                for the bakery request so you can explore BriefReady even when the server is asleep
                or unavailable.
              </p>
            </div>
            {savedUserDraft && (
              <button
                type="button"
                onClick={handleRestoreUserDraft}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Return to my draft
              </button>
            )}
          </div>
        )}

        {isStaleResult && (
          <div
            role="status"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-950"
          >
            You edited the request text above. The results below still match the previous submitted
            message — click &ldquo;Analyse request&rdquo; to refresh.
          </div>
        )}

        {result && (
          <>
            <ExportBar
              result={result}
              briefFields={briefFields}
              deliverables={deliverables}
              questions={result.questions || []}
              questionAnswers={questionAnswers}
              clientChoices={clientChoices}
              proofDoneChecked={proofDoneChecked}
            />

            <EvidenceView
              result={result}
              addedSuggestionIds={addedSuggestionIds}
              onAddSuggestion={handleAddSuggestion}
            />

            <BriefEditor
              briefFields={briefFields}
              deliverables={deliverables}
              onUpdateBriefField={handleUpdateBriefField}
              onResetBriefField={handleResetBriefField}
              onToggleDeliverable={handleToggleDeliverable}
              onAddDeliverable={handleAddDeliverable}
              onRemoveDeliverable={handleRemoveDeliverable}
              onUpdateDeliverableTitle={handleUpdateDeliverableTitle}
            />

            <QuestionsPanel
              questions={result.questions || []}
              answers={questionAnswers}
              onUpdateAnswer={handleUpdateQuestionAnswer}
            />

            <PreviewChoices
              choices={clientChoices}
              onSaveChoice={handleSaveChoice}
              onClearChoice={handleClearChoice}
            />

            <ScopeGuardPanel
              agreedItems={agreedItemsForScopeGuard}
              deliverables={deliverables}
              scopeState={scopeState}
              onUpdateScopeState={setScopeState}
              onApproveFinding={handleApproveScopeFinding}
            />

            <WillList
              deliverables={deliverables}
              openFieldCount={briefFields.filter((f) => f.origin === "open").length}
            />

            <ProofOfDonePanel
              deliverables={deliverables}
              openFieldCount={briefFields.filter((f) => f.origin === "open").length}
              checkedMap={proofDoneChecked}
              onToggleChecked={handleToggleProofDone}
            />
          </>
        )}
      </main>

      <footer className="border-t border-[#e6e2d8] bg-white/70 py-5 text-center text-xs text-stone-500">
        BriefReady by Team Nexora · No account or database required · Remove personal details before
        pasting client messages.
      </footer>
    </div>
  );
}
