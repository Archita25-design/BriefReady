"""Pydantic models for Gemini structured output and BriefReady API contracts."""

from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

CategoryId = Literal[
    "project_goal",
    "pages_structure",
    "core_features",
    "payment",
    "content_media",
    "timeline_deadline",
    "budget",
    "design_style",
    "target_audience",
    "domain_hosting",
    "maintenance_handover",
    "legal_policies",
    "other",
]

OwnerType = Literal["Client", "Builder", "Both", "Unassigned"]
PriorityType = Literal["high", "medium", "low"]


# --- Gemini structured output schemas ---

class ExtractedItemRaw(BaseModel):
    category: CategoryId = Field(
        description="Closest website-project checklist category for this point."
    )
    quote: str = Field(
        description=(
            "Exact verbatim substring copied character-for-character from the client's message. "
            "Never paraphrase, fix spelling, or invent words."
        )
    )
    interpretation: str = Field(
        description="Short plain-English summary of what this quote states or asks."
    )
    owner: OwnerType = Field(
        description="Who is responsible for acting on or providing this item."
    )
    status_hint: Literal["confirmed", "unclear"] = Field(
        description=(
            "Use 'unclear' if the quote is vague, subjective, hedged, negated, a question, or lacks concrete detail. "
            "Use 'confirmed' only for direct, unambiguous factual statements."
        )
    )
    uncertainty_reason: str = Field(
        default="",
        description="If status_hint is 'unclear', briefly explain why (e.g., subjective word, no date, hedged).",
    )
    is_suggestion: bool = Field(
        default=False,
        description="True only if this is an inferred idea not explicitly stated in the message.",
    )


class SuggestionRaw(BaseModel):
    category: CategoryId = Field(description="Checklist category this optional idea belongs to.")
    title: str = Field(description="Short action-oriented title for the optional suggestion.")
    detail: str = Field(description="Brief plain-English description of the suggested addition.")
    why_suggested: str = Field(description="Why a freelancer might consider offering this.")
    owner: OwnerType = Field(description="Likely owner if the user chooses to add it.")


class GeminiExtractionOutput(BaseModel):
    items: list[ExtractedItemRaw] = Field(
        default_factory=list,
        description=(
            "All stated points extracted from the client message, each backed by an exact verbatim quote. "
            "Split vague adjectives like 'modern' or 'quickly' into their own separate items so clear facts stay distinct."
        ),
    )
    suggestions: list[SuggestionRaw] = Field(
        default_factory=list,
        description=(
            "Optional AI ideas NOT explicitly stated in the message. These are never added to the brief automatically."
        ),
    )


# --- API request / response schemas ---

class AnalyzeRequest(BaseModel):
    text: str = Field(default="", description="Raw client project request pasted by the freelancer.")


class QuoteSpan(BaseModel):
    start: int
    end: int
    text: str


class VerifiedItem(BaseModel):
    id: str
    category: str
    category_label: str
    status: Literal["confirmed", "unclear"]
    quote: str
    spans: list[QuoteSpan]
    interpretation: str
    owner: OwnerType
    gate_reasons: list[str] = Field(default_factory=list)
    source_label: str


class RejectedQuote(BaseModel):
    category: str
    quote: str
    interpretation: str
    reason: str


class MissingItem(BaseModel):
    id: str
    category: str
    label: str
    priority: PriorityType
    description: str
    default_owner: OwnerType


class SuggestionItem(BaseModel):
    id: str
    category: str
    category_label: str
    title: str
    detail: str
    why_suggested: str
    owner: OwnerType


class ClientQuestion(BaseModel):
    id: str
    rank: int
    priority: PriorityType
    category: str
    question: str
    why_we_ask: str
    related_quote: Optional[str] = None
    source_status: Literal["unclear", "missing"]


class BriefField(BaseModel):
    key: str
    label: str
    value: Optional[str] = None
    display_value: str
    origin: Literal["confirmed", "open", "user"]
    owner: OwnerType
    evidence_quote: Optional[str] = None


class DeliverableItem(BaseModel):
    id: str
    title: str
    category: str
    owner: OwnerType
    evidence_quote: Optional[str] = None
    origin: Literal["confirmed", "user"]
    checked: bool = False


class AnalyzeResponse(BaseModel):
    is_sample: bool = False
    label: Optional[str] = None
    model: Optional[str] = None
    original_text: str
    confirmed: list[VerifiedItem]
    unclear: list[VerifiedItem]
    missing: list[MissingItem]
    suggestions: list[SuggestionItem]
    rejected_quotes: list[RejectedQuote]
    questions: list[ClientQuestion]
    brief_fields: list[BriefField]
    deliverables: list[DeliverableItem]
    warnings: list[str] = Field(default_factory=list)
