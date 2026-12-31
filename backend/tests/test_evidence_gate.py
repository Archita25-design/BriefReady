"""Unit tests for the Evidence Gate, wording rules, and input validation.

Covers clear, vague, hedged, negated, question, invented quote, suggestion isolation,
missing checklist items, gibberish, non-English, empty, too-short, and too-long inputs.
No real Gemini API key is required.
"""

from __future__ import annotations

import pytest

from evidence_gate import CHECKLIST, run_evidence_gate
from input_guard import validate_request_text
from question_builder import build_questions
from sample_data import SAMPLE_REQUEST_TEXT, get_sample_response
from schemas import ExtractedItemRaw, GeminiExtractionOutput, SuggestionRaw
from vague_rules import evaluate_quote_rules


# --- Evidence Gate & Quote Position Checks ---

def test_exact_quote_confirmed_with_computed_positions():
    text = "Need a website for my bakery. Customers should be able to order cakes."
    extraction = GeminiExtractionOutput(
        items=[
            ExtractedItemRaw(
                category="project_goal",
                quote="website for my bakery",
                interpretation="Build a bakery website",
                owner="Builder",
                status_hint="confirmed",
            ),
            ExtractedItemRaw(
                category="core_features",
                quote="Customers should be able to order cakes",
                interpretation="Cake ordering feature",
                owner="Both",
                status_hint="confirmed",
            ),
        ]
    )

    result = run_evidence_gate(text, extraction)
    assert len(result["confirmed"]) == 2
    assert len(result["unclear"]) == 0
    assert len(result["rejected_quotes"]) == 0

    first = result["confirmed"][0]
    span = first.spans[0]
    assert text[span.start:span.end] == first.quote
    assert span.text == first.quote
    assert first.source_label == "Confirmed by exact quote"


def test_invented_and_paraphrased_quotes_are_rejected():
    text = "I need a website to showcase my bakery menu and store hours."
    extraction = GeminiExtractionOutput(
        items=[
            ExtractedItemRaw(
                category="payment",
                quote="accept credit card payments online",
                interpretation="Online card payments",
                owner="Builder",
                status_hint="confirmed",
            ),
            ExtractedItemRaw(
                category="pages_structure",
                quote="bakery menu and opening times",  # paraphrased "store hours" -> "opening times"
                interpretation="Menu and hours page",
                owner="Both",
                status_hint="confirmed",
            ),
            ExtractedItemRaw(
                category="project_goal",
                quote="showcase my bakery menu",
                interpretation="Display bakery menu online",
                owner="Builder",
                status_hint="confirmed",
            ),
        ]
    )

    result = run_evidence_gate(text, extraction)
    assert len(result["confirmed"]) == 1
    assert result["confirmed"][0].quote == "showcase my bakery menu"
    assert len(result["rejected_quotes"]) == 2
    assert all("not found verbatim" in r.reason for r in result["rejected_quotes"])


def test_case_insensitive_match_preserves_original_text_slice():
    text = "Build a Website for my Catering Business in Pune."
    extraction = GeminiExtractionOutput(
        items=[
            ExtractedItemRaw(
                category="project_goal",
                quote="website for my catering business",
                interpretation="Catering website",
                owner="Builder",
                status_hint="confirmed",
            )
        ]
    )
    result = run_evidence_gate(text, extraction)
    assert len(result["confirmed"]) == 1
    item = result["confirmed"][0]
    assert item.quote == "Website for my Catering Business"
    assert text[item.spans[0].start:item.spans[0].end] == item.quote


def test_multiple_occurrences_compute_all_spans():
    text = "We sell cakes online. Custom cakes need a photo gallery for cakes."
    extraction = GeminiExtractionOutput(
        items=[
            ExtractedItemRaw(
                category="core_features",
                quote="cakes",
                interpretation="Mentions cakes",
                owner="Both",
                status_hint="confirmed",
            )
        ]
    )
    result = run_evidence_gate(text, extraction)
    assert len(result["confirmed"][0].spans) == 3
    for sp in result["confirmed"][0].spans:
        assert text[sp.start:sp.end] == "cakes"


def test_ai_suggestions_never_enter_confirmed_or_deliverables():
    text = "I need a website for my yoga studio with a class schedule."
    extraction = GeminiExtractionOutput(
        items=[
            ExtractedItemRaw(
                category="project_goal",
                quote="website for my yoga studio",
                interpretation="Yoga studio website",
                owner="Builder",
                status_hint="confirmed",
            ),
            ExtractedItemRaw(
                category="payment",
                quote="online membership billing",
                interpretation="Add recurring payments",
                owner="Builder",
                status_hint="confirmed",
                is_suggestion=True,
            ),
        ],
        suggestions=[
            SuggestionRaw(
                category="legal_policies",
                title="Add health waiver form",
                detail="Collect waivers before first class.",
                why_suggested="Common for studios.",
                owner="Client",
            )
        ],
    )
    result = run_evidence_gate(text, extraction)
    assert len(result["confirmed"]) == 1
    assert len(result["suggestions"]) == 2
    assert len(result["deliverables"]) == 1
    assert result["deliverables"][0].title == "Yoga studio website"
    payment_field = next(f for f in result["brief_fields"] if f.key == "payment")
    assert payment_field.origin == "open"
    assert payment_field.display_value == "To be confirmed"


def test_missing_items_come_from_checklist_json():
    text = "Need a website for my bakery. I'll send photos."
    extraction = GeminiExtractionOutput(
        items=[
            ExtractedItemRaw(
                category="project_goal",
                quote="website for my bakery",
                interpretation="Bakery website",
                owner="Builder",
                status_hint="confirmed",
            ),
            ExtractedItemRaw(
                category="content_media",
                quote="I'll send photos",
                interpretation="Client supplies photos",
                owner="Client",
                status_hint="confirmed",
            ),
        ]
    )
    result = run_evidence_gate(text, extraction)
    missing_cats = {m.category for m in result["missing"]}
    expected_cats = {c["category"] for c in CHECKLIST} - {"project_goal", "content_media"}
    assert missing_cats == expected_cats


def test_sample_bakery_response_passes_evidence_gate():
    sample = get_sample_response()
    assert sample.is_sample is True
    assert sample.label == "Sample result"
    assert sample.original_text == SAMPLE_REQUEST_TEXT
    confirmed_quotes = {i.quote for i in sample.confirmed}
    unclear_quotes = {i.quote for i in sample.unclear}
    assert "website for my bakery" in confirmed_quotes
    assert "Customers should be able to order cakes" in confirmed_quotes
    assert "I'll send photos" in confirmed_quotes
    assert "modern" in unclear_quotes
    assert "quickly" in unclear_quotes
    assert len(sample.rejected_quotes) == 0
    assert len(sample.questions) > 0
    assert sample.questions[0].rank == 1


# --- Vague, Hedged, Negated, Question, and Clear Wording ---

@pytest.mark.parametrize(
    "quote",
    [
        "modern",
        "quickly",
        "a clean and simple layout",
        "affordable price",
        "some pages and stuff",
    ],
)
def test_vague_wording_flagged_unclear(quote: str):
    reasons = evaluate_quote_rules(quote)
    assert reasons, f"Expected vague wording to be flagged: {quote!r}"
    assert any("Vague" in r for r in reasons)


@pytest.mark.parametrize(
    "quote",
    [
        "Maybe customers can pick up in store",
        "We might need a blog later",
        "Not sure about online payment yet",
        "I think we would like a dark theme",
        "Delivery area depends on distance",
    ],
)
def test_hedged_wording_flagged_unclear(quote: str):
    reasons = evaluate_quote_rules(quote)
    assert reasons, f"Expected hedged wording to be flagged: {quote!r}"
    assert any("Hedged" in r for r in reasons)


@pytest.mark.parametrize(
    "quote",
    [
        "I don't want online payment",
        "I won't send photos until next month",
        "No shopping cart needed",
        "Build it without a blog",
        "Customers cannot cancel after baking starts",
    ],
)
def test_negated_wording_flagged_unclear(quote: str):
    reasons = evaluate_quote_rules(quote)
    assert reasons, f"Expected negated wording to be flagged: {quote!r}"
    assert any("Negated" in r for r in reasons)


@pytest.mark.parametrize(
    "quote",
    [
        "Can we add live chat?",
        "Should we include a pricing table",
        "Do you offer hosting?",
        "What if customers want gift cards?",
    ],
)
def test_question_wording_flagged_unclear(quote: str):
    reasons = evaluate_quote_rules(quote)
    assert reasons, f"Expected question wording to be flagged: {quote!r}"
    assert any("Question" in r for r in reasons)


@pytest.mark.parametrize(
    "quote",
    [
        "website for my bakery",
        "Customers should be able to order cakes",
        "I'll send photos",
        "Launch date is 15 January 2027",
        "Four pages: Home, Menu, About, Contact",
    ],
)
def test_clear_statements_stay_confirmed(quote: str):
    reasons = evaluate_quote_rules(quote)
    assert reasons == [], f"Did not expect clear quote to be flagged: {quote!r} -> {reasons}"


def test_context_catches_negation_hedge_and_question_around_short_quote():
    # Negation outside quote
    t_neg = "I don't want online payment on the site."
    s = t_neg.index("online payment")
    reasons_neg = evaluate_quote_rules("online payment", t_neg, s, s + len("online payment"))
    assert any("Negated context" in r for r in reasons_neg)

    # Hedge outside quote
    t_hedge = "Maybe we add a customer gallery."
    s2 = t_hedge.index("customer gallery")
    reasons_hedge = evaluate_quote_rules("customer gallery", t_hedge, s2, s2 + len("customer gallery"))
    assert any("Hedged context" in r for r in reasons_hedge)

    # Question mark outside quote
    t_q = "Can we support WhatsApp ordering?"
    s3 = t_q.index("WhatsApp ordering")
    reasons_q = evaluate_quote_rules("WhatsApp ordering", t_q, s3, s3 + len("WhatsApp ordering"))
    assert any("Question context" in r for r in reasons_q)

    # Unrelated vague adjective elsewhere in sentence must NOT poison a clear core fact
    t_bakery = "Need a modern website for my bakery, quickly."
    s4 = t_bakery.index("website for my bakery")
    assert evaluate_quote_rules("website for my bakery", t_bakery, s4, s4 + len("website for my bakery")) == []


def test_questions_are_prioritised_and_include_why_we_ask():
    text = "I don't want online payment. Maybe a blog later?"
    extraction = GeminiExtractionOutput(
        items=[
            ExtractedItemRaw(
                category="payment",
                quote="I don't want online payment",
                interpretation="Client excludes online payment",
                owner="Client",
                status_hint="confirmed",  # Gate must override to unclear
            ),
            ExtractedItemRaw(
                category="pages_structure",
                quote="Maybe a blog later?",
                interpretation="Optional blog page",
                owner="Both",
                status_hint="unclear",
            ),
        ]
    )
    gated = run_evidence_gate(text, extraction)
    assert len(gated["confirmed"]) == 0
    assert len(gated["unclear"]) == 2
    questions = build_questions(gated["unclear"], gated["missing"])
    assert questions[0].priority == "high"
    assert questions[0].source_status == "unclear"
    assert all(q.why_we_ask for q in questions)
    ranks = [q.rank for q in questions]
    assert ranks == list(range(1, len(questions) + 1))


# --- Input Guard Tests ---

def test_input_guard_empty_and_short():
    assert validate_request_text("").code == "empty"
    assert validate_request_text("   \n\t ").code == "empty"
    assert validate_request_text("Hi there").code == "too_short"
    assert validate_request_text("Bakery site").code == "too_short"


def test_input_guard_too_long():
    too_long = ("Need a website for my bakery with cakes and photos. " * 120)
    err = validate_request_text(too_long)
    assert err is not None
    assert err.code == "too_long"


@pytest.mark.parametrize(
    "text",
    [
        "asdfghjkl qwertyuiop zxcvbnm asdfghjkl",
        "aaaaaaaaaa bbbbbbbbb cccccccccc dddddddddd",
        "xkcd qwrty zxcvb bnmjk plmko",
        "12345 67890 !@#$% ^&*() 998877",
        "blorf snargle flim flam quox pelt grunk",
    ],
)
def test_input_guard_gibberish(text: str):
    err = validate_request_text(text)
    assert err is not None, f"Expected gibberish rejection for: {text!r}"
    assert err.code == "gibberish"


@pytest.mark.parametrize(
    "text",
    [
        "मुझे अपनी बेकरी के लिए एक वेबसाइट चाहिए जहाँ ग्राहक केक ऑर्डर कर सकें।",
        "Necesito un sitio web moderno para mi panadería y clientes para pedir pasteles.",
        "Bonjour, nous avons besoin d'un site web pour notre boulangerie avec commande.",
        "Ich brauche eine neue Website für meine Bäckerei mit Fotos und Preisen.",
        "Мне нужен современный сайт для моей пекарни с заказом тортов.",
        "Mujhe meri bakery ke liye ek website chahiye jaldi banana hai.",
    ],
)
def test_input_guard_non_english(text: str):
    err = validate_request_text(text)
    assert err is not None, f"Expected non-English rejection for: {text!r}"
    assert err.code == "non_english"


def test_input_guard_accepts_clear_english_requests():
    assert validate_request_text(SAMPLE_REQUEST_TEXT) is None
    assert validate_request_text(
        "We need a 4-page portfolio site for our architecture studio with a contact form. Launch by 20 February."
    ) is None


# --- Salon Feedback Regression Tests ---

def test_owners_are_set_in_code_by_category_and_match_brief_fields():
    text = (
        "Need a clean website for my salon, soon. "
        "Customers can book haircuts. I'll send price lists."
    )
    extraction = GeminiExtractionOutput(
        items=[
            ExtractedItemRaw(
                category="design_style",
                quote="clean",
                interpretation="Client wants a clean visual style",
                owner="Builder",  # AI says Builder -> code must override to Client
                status_hint="unclear",
            ),
            ExtractedItemRaw(
                category="timeline_deadline",
                quote="soon",
                interpretation="Client wants the site launched soon",
                owner="Builder",  # AI says Builder -> code must override to Both
                status_hint="unclear",
            ),
            ExtractedItemRaw(
                category="project_goal",
                quote="website for my salon",
                interpretation="Website for the client's salon",
                owner="Builder",  # AI says Builder -> code must override to Client
                status_hint="confirmed",
            ),
            ExtractedItemRaw(
                category="content_media",
                quote="I'll send price lists",
                interpretation="Client will provide price lists",
                owner="Builder",  # AI says Builder -> code must override to Client
                status_hint="confirmed",
            ),
        ],
        suggestions=[
            SuggestionRaw(
                category="legal_policies",
                title="Add cancellation notice",
                detail="Show appointment cancellation terms.",
                why_suggested="Reduces missed bookings.",
                owner="Builder",  # AI says Builder -> code must override to Client
            )
        ],
    )

    gated = run_evidence_gate(text, extraction)
    brief_by_key = {f.key: f for f in gated["brief_fields"]}

    clean_item = next(i for i in gated["unclear"] if i.quote == "clean")
    soon_item = next(i for i in gated["unclear"] if i.quote == "soon")
    assert clean_item.owner == "Client" == brief_by_key["design_style"].owner
    assert soon_item.owner == "Both" == brief_by_key["timeline_deadline"].owner

    for item in gated["confirmed"]:
        assert item.owner == brief_by_key[item.category].owner

    for deliv, item in zip(gated["deliverables"], gated["confirmed"]):
        assert deliv.owner == item.owner

    assert gated["suggestions"][0].owner == "Client" == brief_by_key["legal_policies"].owner


def test_hedged_payment_question_uses_plain_wording():
    text = "Need a website for my salon. Maybe customers can pay online later."
    extraction = GeminiExtractionOutput(
        items=[
            ExtractedItemRaw(
                category="payment",
                quote="Maybe customers can pay online later",
                interpretation="Client is unsure whether online payments are needed right away",
                owner="Builder",
                status_hint="unclear",
            )
        ]
    )
    gated = run_evidence_gate(text, extraction)
    questions = build_questions(gated["unclear"], gated["missing"])
    payment_q = next(q for q in questions if q.category == "Payments & Checkout")
    assert payment_q.question == "Do you want online payment in the first version, later, or not at all?"
    assert payment_q.source_status == "unclear"


def test_non_hedged_and_missing_payment_do_not_use_hedged_question():
    expected_hedged = "Do you want online payment in the first version, later, or not at all?"

    # Negated payment wording
    neg_text = "Need a website for my salon. I don't want online payment."
    neg_ext = GeminiExtractionOutput(
        items=[
            ExtractedItemRaw(
                category="payment",
                quote="I don't want online payment",
                interpretation="Client excludes online payment",
                owner="Client",
                status_hint="unclear",
            )
        ]
    )
    neg_gated = run_evidence_gate(neg_text, neg_ext)
    neg_qs = build_questions(neg_gated["unclear"], neg_gated["missing"])
    neg_payment_q = next(q for q in neg_qs if q.category == "Payments & Checkout")
    assert neg_payment_q.question != expected_hedged

    # Missing payment (not mentioned at all)
    miss_text = "Need a website for my salon with booking."
    miss_ext = GeminiExtractionOutput(items=[])
    miss_gated = run_evidence_gate(miss_text, miss_ext)
    miss_qs = build_questions(miss_gated["unclear"], miss_gated["missing"])
    miss_payment_q = next(q for q in miss_qs if q.category == "Payments & Checkout")
    assert miss_payment_q.source_status == "missing"
    assert miss_payment_q.question != expected_hedged

    # Pure question payment wording (not hedged)
    q_text = "Need a website for my salon. Can we accept online payment?"
    q_ext = GeminiExtractionOutput(
        items=[
            ExtractedItemRaw(
                category="payment",
                quote="Can we accept online payment?",
                interpretation="Client asks about online payment",
                owner="Client",
                status_hint="unclear",
            )
        ]
    )
    q_gated = run_evidence_gate(q_text, q_ext)
    q_qs = build_questions(q_gated["unclear"], q_gated["missing"])
    q_payment_q = next(q for q in q_qs if q.category == "Payments & Checkout")
    assert q_payment_q.question != expected_hedged


# --- Root-Cause Regression Tests (T02/T05/T07/T08) ---

def test_trailing_period_prevents_context_bleeding_into_next_sentence():
    t02 = "Show our menu with prices. Can you add table booking?"
    q_menu = "Show our menu with prices."
    assert evaluate_quote_rules(q_menu, t02, t02.index(q_menu), t02.index(q_menu) + len(q_menu)) == []
    q_book = "Can you add table booking?"
    assert any("Question" in r for r in evaluate_quote_rules(q_book, t02, t02.index(q_book), t02.index(q_book) + len(q_book)))

    t05 = "Add a page for membership plans. Maybe a blog."
    q_plans = "Add a page for membership plans."
    assert evaluate_quote_rules(q_plans, t05, t05.index(q_plans), t05.index(q_plans) + len(q_plans)) == []

    t08 = "Show room types and photos. Is hosting included?"
    q_rooms = "Show room types and photos."
    assert evaluate_quote_rules(q_rooms, t08, t08.index(q_rooms), t08.index(q_rooms) + len(q_rooms)) == []


@pytest.mark.parametrize(
    "full_text,quote",
    [
        ("Budget is around 15000.", "Budget is around 15000"),
        ("Budget is around 15000.", "15000"),
        ("Cost is about ₹15,000 for setup.", "₹15,000"),
        ("Cost is roughly Rs. 20000.", "Rs. 20000"),
        ("Budget approx Rs 12000.", "approx Rs 12000"),
        ("Budget is about $500.", "about $500"),
    ],
)
def test_approximate_estimates_flagged_unclear_including_multidigit_and_currency(full_text: str, quote: str):
    start = full_text.index(quote)
    reasons = evaluate_quote_rules(quote, full_text, start, start + len(quote))
    assert reasons, f"Expected approximate estimate to be flagged: {quote!r} in {full_text!r}"

