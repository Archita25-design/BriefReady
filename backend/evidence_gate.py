"""Deterministic Evidence Gate.

Core guarantee:
- An item is Confirmed ONLY if its exact quote exists verbatim in the original request
  (character positions computed in code) AND no vague/hedged/negated/question rule triggers
  AND the AI did not flag it as unclear.
- Invented/paraphrased quotes are rejected and never shown as Confirmed.
- AI suggestions never enter Confirmed, Brief fields, or Deliverables automatically.
- Missing items come strictly from backend/checklist.json.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from schemas import (
    BriefField,
    DeliverableItem,
    GeminiExtractionOutput,
    MissingItem,
    QuoteSpan,
    RejectedQuote,
    SuggestionItem,
    VerifiedItem,
)
from vague_rules import evaluate_quote_rules

CHECKLIST_PATH = Path(__file__).resolve().parent / "checklist.json"


def load_checklist() -> list[dict[str, Any]]:
    with CHECKLIST_PATH.open("r", encoding="utf-8") as fh:
        return json.load(fh)


CHECKLIST: list[dict[str, Any]] = load_checklist()
CHECKLIST_BY_ID: dict[str, dict[str, Any]] = {item["category"]: item for item in CHECKLIST}


def get_category_label(category: str) -> str:
    if category in CHECKLIST_BY_ID:
        return CHECKLIST_BY_ID[category]["label"]
    return "Other Details"


def get_category_owner(category: str) -> str:
    """Return the deterministic default owner from checklist.json for a category."""
    if category in CHECKLIST_BY_ID:
        return CHECKLIST_BY_ID[category]["default_owner"]
    return "Unassigned"


def find_exact_spans(original_text: str, quote: str) -> tuple[str, list[QuoteSpan]]:
    """Find all verbatim occurrences of quote in original_text.

    Tries exact case-sensitive match first, then case-insensitive exact substring match
    (returning the actual original slice text so displayed quotes stay verbatim).
    """
    cleaned = (quote or "").strip()
    if not cleaned:
        return "", []

    # Exact case-sensitive match first
    spans: list[QuoteSpan] = []
    start = 0
    while True:
        idx = original_text.find(cleaned, start)
        if idx == -1:
            break
        end = idx + len(cleaned)
        spans.append(QuoteSpan(start=idx, end=end, text=original_text[idx:end]))
        start = idx + 1

    if spans:
        return cleaned, spans

    # Fallback: case-insensitive verbatim substring (still exact character positions, no paraphrasing)
    pattern = re.compile(re.escape(cleaned), re.IGNORECASE)
    for match in pattern.finditer(original_text):
        spans.append(QuoteSpan(start=match.start(), end=match.end(), text=match.group(0)))

    if spans:
        return spans[0].text, spans

    return "", []


def _build_brief_fields(confirmed: list[VerifiedItem]) -> list[BriefField]:
    """Build editable brief fields strictly from Confirmed items; open fields say 'To be confirmed'."""
    by_category: dict[str, list[VerifiedItem]] = {}
    for item in confirmed:
        by_category.setdefault(item.category, []).append(item)

    fields: list[BriefField] = []
    for entry in CHECKLIST:
        cat = entry["category"]
        matched = by_category.get(cat, [])
        if matched:
            combined = "; ".join(m.interpretation.rstrip(".") for m in matched)
            first_quote = matched[0].quote
            owner = get_category_owner(cat)
            fields.append(
                BriefField(
                    key=cat,
                    label=entry["label"],
                    value=combined,
                    display_value=combined,
                    origin="confirmed",
                    owner=owner,
                    evidence_quote=first_quote,
                )
            )
        else:
            fields.append(
                BriefField(
                    key=cat,
                    label=entry["label"],
                    value=None,
                    display_value="To be confirmed",
                    origin="open",
                    owner=entry["default_owner"],
                    evidence_quote=None,
                )
            )
    return fields


def _build_deliverables(confirmed: list[VerifiedItem]) -> list[DeliverableItem]:
    """Create initial deliverables checklist strictly from Confirmed items."""
    deliverables: list[DeliverableItem] = []
    for idx, item in enumerate(confirmed, start=1):
        deliverables.append(
            DeliverableItem(
                id=f"del-{idx}",
                title=item.interpretation.strip(),
                category=item.category_label,
                owner=item.owner,
                evidence_quote=item.quote,
                origin="confirmed",
                checked=False,
            )
        )
    return deliverables


def run_evidence_gate(
    original_text: str,
    extraction: GeminiExtractionOutput,
) -> dict[str, Any]:
    """Verify Gemini extraction against original_text and checklist.json."""
    confirmed: list[VerifiedItem] = []
    unclear: list[VerifiedItem] = []
    rejected_quotes: list[RejectedQuote] = []
    suggestions: list[SuggestionItem] = []
    seen_keys: set[tuple[str, str]] = set()
    mentioned_categories: set[str] = set()

    # Copy explicit AI suggestions first (never auto-added to brief or deliverables)
    for s_idx, sug in enumerate(extraction.suggestions, start=1):
        suggestions.append(
            SuggestionItem(
                id=f"sug-{s_idx}",
                category=sug.category,
                category_label=get_category_label(sug.category),
                title=sug.title.strip(),
                detail=sug.detail.strip(),
                why_suggested=sug.why_suggested.strip(),
                owner=get_category_owner(sug.category),
            )
        )

    item_counter = 0
    for raw in extraction.items:
        # AI-flagged inferred ideas are routed to optional suggestions, never Confirmed/Unclear
        if raw.is_suggestion:
            suggestions.append(
                SuggestionItem(
                    id=f"sug-{len(suggestions) + 1}",
                    category=raw.category,
                    category_label=get_category_label(raw.category),
                    title=raw.interpretation.strip(),
                    detail=raw.uncertainty_reason.strip() or "Suggested by AI — not explicitly stated by the client.",
                    why_suggested="Flagged as an inference rather than a direct client quote.",
                    owner=get_category_owner(raw.category),
                )
            )
            continue

        matched_quote, spans = find_exact_spans(original_text, raw.quote)
        if not spans:
            rejected_quotes.append(
                RejectedQuote(
                    category=get_category_label(raw.category),
                    quote=(raw.quote or "").strip(),
                    interpretation=raw.interpretation.strip(),
                    reason="Quote was not found verbatim in the original request, so it was rejected by the Evidence Gate.",
                )
            )
            continue

        dedupe_key = (raw.category, matched_quote.lower())
        if dedupe_key in seen_keys:
            continue
        seen_keys.add(dedupe_key)

        first_span = spans[0]
        reasons = evaluate_quote_rules(
            matched_quote,
            original_text=original_text,
            span_start=first_span.start,
            span_end=first_span.end,
        )

        if raw.status_hint == "unclear":
            ai_reason = raw.uncertainty_reason.strip()
            if ai_reason:
                reasons.append(f"AI review note: {ai_reason}")
            else:
                reasons.append("Needs clarification before adding to the agreed brief")

        item_counter += 1
        is_unclear = bool(reasons)
        status = "unclear" if is_unclear else "confirmed"
        source_label = "Unclear — needs client confirmation" if is_unclear else "Confirmed by exact quote"

        verified = VerifiedItem(
            id=f"{status}-{item_counter}",
            category=raw.category,
            category_label=get_category_label(raw.category),
            status=status,
            quote=matched_quote,
            spans=spans,
            interpretation=raw.interpretation.strip(),
            owner=get_category_owner(raw.category),
            gate_reasons=reasons,
            source_label=source_label,
        )

        if raw.category in CHECKLIST_BY_ID:
            mentioned_categories.add(raw.category)

        if is_unclear:
            unclear.append(verified)
        else:
            confirmed.append(verified)

    # Missing items come strictly from checklist.json categories not mentioned at all
    missing: list[MissingItem] = []
    for entry in CHECKLIST:
        if entry["category"] not in mentioned_categories:
            missing.append(
                MissingItem(
                    id=f"miss-{entry['id']}",
                    category=entry["category"],
                    label=entry["label"],
                    priority=entry["priority"],
                    description=entry["description"],
                    default_owner=entry["default_owner"],
                )
            )

    brief_fields = _build_brief_fields(confirmed)
    deliverables = _build_deliverables(confirmed)

    return {
        "confirmed": confirmed,
        "unclear": unclear,
        "missing": missing,
        "suggestions": suggestions,
        "rejected_quotes": rejected_quotes,
        "brief_fields": brief_fields,
        "deliverables": deliverables,
    }
