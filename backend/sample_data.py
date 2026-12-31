"""Cached sample result built from docs/samples.txt and verified through the real Evidence Gate."""

from __future__ import annotations

from evidence_gate import run_evidence_gate
from question_builder import build_questions
from schemas import (
    AnalyzeResponse,
    ExtractedItemRaw,
    GeminiExtractionOutput,
    SuggestionRaw,
)

SAMPLE_REQUEST_TEXT = (
    "Need a modern website for my bakery, quickly. "
    "Customers should be able to order cakes. I'll send photos."
)

_SAMPLE_EXTRACTION = GeminiExtractionOutput(
    items=[
        ExtractedItemRaw(
            category="project_goal",
            quote="website for my bakery",
            interpretation="Build a website for the client's bakery business",
            owner="Builder",
            status_hint="confirmed",
            uncertainty_reason="",
            is_suggestion=False,
        ),
        ExtractedItemRaw(
            category="core_features",
            quote="Customers should be able to order cakes",
            interpretation="Allow customers to place cake orders on the website",
            owner="Both",
            status_hint="confirmed",
            uncertainty_reason="",
            is_suggestion=False,
        ),
        ExtractedItemRaw(
            category="content_media",
            quote="I'll send photos",
            interpretation="Client will supply photos for the website",
            owner="Client",
            status_hint="confirmed",
            uncertainty_reason="",
            is_suggestion=False,
        ),
        ExtractedItemRaw(
            category="design_style",
            quote="modern",
            interpretation="Client wants a modern visual style (not yet defined)",
            owner="Client",
            status_hint="unclear",
            uncertainty_reason="Subjective style word without reference sites or brand colours",
            is_suggestion=False,
        ),
        ExtractedItemRaw(
            category="timeline_deadline",
            quote="quickly",
            interpretation="Client wants a fast turnaround (no target date given)",
            owner="Both",
            status_hint="unclear",
            uncertainty_reason="No specific launch date or milestone provided",
            is_suggestion=False,
        ),
    ],
    suggestions=[
        SuggestionRaw(
            category="pages_structure",
            title="Include a cake gallery and pricing menu",
            detail="A visual menu page helps customers browse flavours, sizes, and prices before ordering.",
            why_suggested="Bakery websites typically reduce back-and-forth enquiries when prices and sizes are visible.",
            owner="Both",
        ),
        SuggestionRaw(
            category="legal_policies",
            title="Add allergen and lead-time notes",
            detail="Show ingredients/allergen warnings and how many days in advance orders must be placed.",
            why_suggested="Prevents mistaken orders and protects the bakery on food-safety expectations.",
            owner="Client",
        ),
    ],
)


def get_sample_response() -> AnalyzeResponse:
    gated = run_evidence_gate(SAMPLE_REQUEST_TEXT, _SAMPLE_EXTRACTION)
    questions = build_questions(gated["unclear"], gated["missing"])
    return AnalyzeResponse(
        is_sample=True,
        label="Sample result",
        model="cached-sample",
        original_text=SAMPLE_REQUEST_TEXT,
        confirmed=gated["confirmed"],
        unclear=gated["unclear"],
        missing=gated["missing"],
        suggestions=gated["suggestions"],
        rejected_quotes=gated["rejected_quotes"],
        questions=questions,
        brief_fields=gated["brief_fields"],
        deliverables=gated["deliverables"],
        warnings=[
            "This is a cached sample result for the example bakery request — not a live AI call."
        ],
    )
