"""Builds prioritised client clarification questions with 'Why we ask' notes."""

from __future__ import annotations

from evidence_gate import CHECKLIST_BY_ID
from schemas import ClientQuestion, MissingItem, PriorityType, VerifiedItem

_PRIORITY_ORDER: dict[str, int] = {"high": 0, "medium": 1, "low": 2}


def _bump_priority(priority: PriorityType) -> PriorityType:
    if priority == "low":
        return "medium"
    return "high"


def _question_for_unclear(item: VerifiedItem) -> tuple[str, str, PriorityType]:
    entry = CHECKLIST_BY_ID.get(item.category)
    base_priority: PriorityType = entry["priority"] if entry else "medium"
    reasons_text = " ".join(item.gate_reasons).lower()

    if any(k in reasons_text for k in ("negated", "hedged", "question")):
        priority = _bump_priority(base_priority)
    else:
        priority = base_priority

    if item.category == "payment" and "hedged" in reasons_text:
        question = "Do you want online payment in the first version, later, or not at all?"
        why = (
            entry["why_we_ask"]
            if entry
            else "Online payments require gateway setup, fees, and extra compliance steps."
        )
    elif item.category == "timeline_deadline":
        question = f"You mentioned \"{item.quote}\". What exact launch date are you aiming for?"
        why = "A specific date lets both sides plan milestones and agree whether the deadline is realistic."
    elif item.category == "design_style":
        question = f"You mentioned \"{item.quote}\". Can you share 1–2 example websites, colours, or styles you like?"
        why = "Examples turn subjective words into a shared visual target before design begins."
    elif item.category == "budget":
        question = f"You mentioned \"{item.quote}\". What concrete budget range do you have in mind?"
        why = "An agreed budget range helps match scope and features before quoting."
    elif "negated" in reasons_text:
        question = f"About \"{item.quote}\": should we explicitly leave this out of scope for now?"
        why = "Confirming exclusions prevents accidental work and protects both sides from scope disputes."
    elif "question" in reasons_text:
        question = f"You asked \"{item.quote}\". Would you like this included in the first version, or saved for later?"
        why = "A clear yes/no decides whether this belongs in scope, timeline, and pricing."
    else:
        question = f"Could you clarify what you mean by \"{item.quote}\" ({item.interpretation.rstrip('.')})?"
        why = (
            entry["why_we_ask"]
            if entry
            else "Clarifying this wording avoids guessing and reduces rework later."
        )

    return question, why, priority


def build_questions(
    unclear: list[VerifiedItem],
    missing: list[MissingItem],
) -> list[ClientQuestion]:
    """Combine unclear-item questions and missing-item checklist questions, sorted by priority."""
    drafts: list[tuple[int, int, str, str, str, str | None, str, PriorityType]] = []

    # Unclear items come before missing items at the same priority level because the client brought them up
    for item in unclear:
        q, why, priority = _question_for_unclear(item)
        drafts.append((
            _PRIORITY_ORDER[priority],
            0,
            item.category_label,
            q,
            why,
            item.quote,
            "unclear",
            priority,
        ))

    for miss in missing:
        entry = CHECKLIST_BY_ID.get(miss.category)
        if not entry:
            continue
        drafts.append((
            _PRIORITY_ORDER[miss.priority],
            1,
            miss.label,
            entry["question_template"],
            entry["why_we_ask"],
            None,
            "missing",
            miss.priority,
        ))

    drafts.sort(key=lambda row: (row[0], row[1]))

    questions: list[ClientQuestion] = []
    for rank, row in enumerate(drafts, start=1):
        _, _, category_label, q, why, related_quote, source_status, priority = row
        questions.append(
            ClientQuestion(
                id=f"q-{rank}",
                rank=rank,
                priority=priority,
                category=category_label,
                question=q,
                why_we_ask=why,
                related_quote=related_quote,
                source_status=source_status,  # type: ignore[arg-type]
            )
        )
    return questions
