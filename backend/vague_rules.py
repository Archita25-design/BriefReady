"""Deterministic wording rules for the Evidence Gate.

Flags vague, hedged, negated, or question wording so guesses never appear as Confirmed.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

# Each entry is (pattern, human-readable label)
_VAGUE_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(modern|sleek|clean|minimal|minimalist|cool|nice|fresh|pretty|beautiful|stunning|attractive|eye-catching|engaging|amazing|awesome|good|great|better|best|top-notch|professional|premium|luxury|classy|vibrant|polished|aesthetic|trendy|stylish)\b", re.I), "subjective design word"),
    (re.compile(r"\b(quickly|quick|fast|asap|soon|urgent|urgently|shortly|eventually|later|sometime|in a bit|rush|right away|as soon as possible|before long)\b", re.I), "vague timing"),
    (re.compile(r"\b(simple|easy|basic|standard|normal|typical|regular|ordinary|straightforward|user-friendly|intuitive|seamless|smooth|scalable|robust|flexible|lightweight)\b", re.I), "undefined quality term"),
    (re.compile(r"\b(some|few|several|various|many|multiple|lots of|a lot of|bunch of|couple of|handful of|more or less|etc\.?|and more|and stuff|stuff|things|kind of stuff)\b", re.I), "unspecified quantity or scope"),
    (re.compile(r"\b(cheap|affordable|budget-friendly|reasonable|low-cost|not too expensive|inexpensive|fair price|within reason)\b", re.I), "unbounded budget or estimate"),
    (re.compile(r"\b(roughly|around|about|approx\.?|approximately)\s+(?:(?:rs\.?|inr|[$₹€£])\s*\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?|a\s+(?:week|month|day|couple|few|dozen)|two|three|four|five|six|seven|eight|nine|ten)\b", re.I), "approximate estimate"),
    (re.compile(r"\b(similar to|like [a-z0-9]+|inspired by|something like|sort of like)\b", re.I), "open-ended comparison"),
]

_HEDGED_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(maybe|perhaps|possibly|probably|hopefully|ideally|hypothetically|tentative|tentatively|supposedly|apparently)\b", re.I), "hedged wording"),
    (re.compile(r"\b(might|may|may be|could|would like|would love|would be nice|nice to have|if possible|if we can|if needed|if time allows)\b", re.I), "hedged or conditional wording"),
    (re.compile(r"\b(not sure|unsure|undecided|uncertain|haven't decided|haven't figured out|still deciding|we'll see|we will see|let's see|tbd|tba|depends|depending)\b", re.I), "undecided wording"),
    (re.compile(r"\b(i think|we think|i guess|i suppose|kind of|sort of|somewhat|thinking about|considering|exploring|open to|or something|either way|-ish|\bish\b)\b", re.I), "tentative phrasing"),
]

_NEGATED_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(not|no|never|none|nothing|neither|nor|nowhere|without|except|unless|exclude|excluding|skip|hold off|no longer|don't|do not|doesn't|does not|didn't|did not|won't|will not|can't|cannot|shouldn't|should not|wouldn't|would not|couldn't|could not|isn't|is not|aren't|are not)\b", re.I), "negated or conditional exclusion"),
]

_QUESTION_START_RE = re.compile(
    r"^\s*(can|could|would|should|will|do|does|did|is|are|was|were|have|has|what|when|where|why|how|which|who)\b",
    re.I,
)
_INLINE_QUESTION_PHRASE_RE = re.compile(
    r"\b(can we|can you|could we|could you|should we|would we|do we|do you|does it|is it possible|what if|how about|is there a way|will it be)\b",
    re.I,
)

# Prefix context checks catch a case where the LLM quotes e.g. "online payment" out of
# "I don't want online payment" or "order cakes" out of "Maybe customers can order cakes".
_PREFIX_HEDGE_RE = re.compile(
    r"(?:\b(maybe|perhaps|possibly|probably|hopefully|ideally|might|could|unsure|not sure|undecided|thinking about|considering|i think|we think|if possible)\b(?:\s+\w+){0,3}\s*)$",
    re.I,
)
_PREFIX_NEGATION_RE = re.compile(
    r"(?:\b(not|no|never|don't|do not|doesn't|does not|won't|will not|can't|cannot|shouldn't|should not|wouldn't|would not|without|exclude|skip|hold off on|no longer)\b(?:\s+\w+){0,2}\s*)$",
    re.I,
)
_PREFIX_QUESTION_RE = re.compile(
    r"(?:\b(can we|could we|should we|would you|do we|do you|does it|is it possible to|what if|how about)\b(?:\s+\w+){0,3}\s*)$",
    re.I,
)
_SUFFIX_HEDGE_RE = re.compile(
    r"^\s*(?:,?\s*(?:maybe|perhaps|possibly|if possible|or something|not sure|i think|we'll see|tbd|tba))\b",
    re.I,
)

_PREFIX_APPROX_RE = re.compile(
    r"(?:\b(roughly|around|about|approx\.?|approximately)\s+(?:(?:rs\.?|inr|[$₹€£])\s*)?)$",
    re.I,
)
_STARTS_WITH_AMOUNT_RE = re.compile(r"^\s*(?:(?:rs\.?|inr|[$₹€£])\s*)?\d", re.I)
_SENTENCE_BOUNDARY_CHARS = ".!?\n;"


@dataclass(frozen=True)
class RuleFinding:
    category: str  # vague | hedged | negated | question
    label: str
    matched_text: str


def _immediate_prefix(original_text: str, start: int, max_chars: int = 45) -> str:
    """Return text immediately preceding the quote within the same sentence."""
    left_limit = max(0, start - max_chars)
    snippet = original_text[left_limit:start]
    # Stop at the nearest sentence boundary so an earlier sentence doesn't bleed in.
    for sep in _SENTENCE_BOUNDARY_CHARS:
        idx = snippet.rfind(sep)
        if idx != -1:
            snippet = snippet[idx + 1:]
    return snippet


def _immediate_suffix(original_text: str, end: int, max_chars: int = 35) -> str:
    """Return text immediately following the quote up to the nearest sentence boundary.

    If the quote already ends with sentence-ending punctuation (e.g. '.'), return '' so
    context checks never bleed into the next sentence.
    """
    if end > 0 and end <= len(original_text) and original_text[end - 1] in _SENTENCE_BOUNDARY_CHARS:
        return ""
    right_limit = min(len(original_text), end + max_chars)
    snippet = original_text[end:right_limit]
    # Preserve '?' if it terminates the sentence containing the quote
    cut = len(snippet)
    for sep in ".!\n;":
        idx = snippet.find(sep)
        if idx != -1 and idx < cut:
            cut = idx
    return snippet[:cut]


def _matches_any(patterns: list[tuple[re.Pattern[str], str]], text: str, kind: str) -> list[RuleFinding]:
    findings: list[RuleFinding] = []
    seen: set[str] = set()
    for pattern, label in patterns:
        match = pattern.search(text)
        if match:
            matched = match.group(0).strip()
            key = f"{kind}:{matched.lower()}"
            if key not in seen:
                seen.add(key)
                findings.append(RuleFinding(category=kind, label=label, matched_text=matched))
    return findings


def evaluate_quote_rules(
    quote: str,
    original_text: str | None = None,
    span_start: int | None = None,
    span_end: int | None = None,
) -> list[str]:
    """Return plain-English reasons why a quote must be marked Unclear. Empty list means clear."""
    reasons: list[str] = []

    def add_reason(text: str) -> None:
        if text not in reasons:
            reasons.append(text)

    # 1. Check the quote itself for vague, hedged, negated, and question wording
    for f in _matches_any(_VAGUE_PATTERNS, quote, "vague"):
        add_reason(f"Vague wording: \"{f.matched_text}\" ({f.label})")

    for f in _matches_any(_HEDGED_PATTERNS, quote, "hedged"):
        add_reason(f"Hedged wording: \"{f.matched_text}\" ({f.label})")

    for f in _matches_any(_NEGATED_PATTERNS, quote, "negated"):
        add_reason(f"Negated wording: \"{f.matched_text}\" ({f.label})")

    if "?" in quote:
        add_reason("Question wording: contains a question mark")
    elif _QUESTION_START_RE.search(quote) or _INLINE_QUESTION_PHRASE_RE.search(quote):
        add_reason("Question wording: phrased as a question rather than a firm requirement")

    # 2. Check immediate surrounding context within the same clause/sentence
    #    for hedged/negated prefixes or a trailing question mark (NOT unrelated vague adjectives).
    if original_text is not None and span_start is not None and span_end is not None:
        prefix = _immediate_prefix(original_text, span_start)
        suffix = _immediate_suffix(original_text, span_end)

        if prefix:
            hedge_match = _PREFIX_HEDGE_RE.search(prefix)
            if hedge_match:
                add_reason(f"Hedged context: preceded by \"{hedge_match.group(1)}\" in the original message")

            neg_match = _PREFIX_NEGATION_RE.search(prefix)
            if neg_match:
                add_reason(f"Negated context: preceded by \"{neg_match.group(1)}\" in the original message")

            q_match = _PREFIX_QUESTION_RE.search(prefix)
            if q_match:
                add_reason(f"Question context: preceded by \"{q_match.group(1)}\" in the original message")

            if _STARTS_WITH_AMOUNT_RE.search(quote):
                approx_match = _PREFIX_APPROX_RE.search(prefix)
                if approx_match:
                    add_reason(
                        f"Vague estimate context: preceded by \"{approx_match.group(1)}\" in the original message"
                    )

        if suffix:
            # Check trailing '?' belonging to the same sentence/clause
            q_idx = suffix.find("?")
            if q_idx != -1:
                add_reason("Question context: part of a question in the original message")

            suffix_hedge = _SUFFIX_HEDGE_RE.search(suffix)
            if suffix_hedge:
                add_reason(f"Hedged context: followed by \"{suffix_hedge.group(0).strip(' ,')}\"")

    return reasons
