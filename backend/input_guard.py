"""Input validation guard for pasted project requests.

Never logs or echoes the full pasted text in errors.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from config import MAX_CHARS, MIN_CHARS

# Common English function/project words used for lightweight offline language/gibberish checks.
_COMMON_ENGLISH_WORDS = frozenset({
    "a", "an", "the", "and", "or", "but", "if", "in", "on", "at", "to", "for", "of",
    "with", "by", "from", "as", "is", "are", "was", "were", "be", "been", "being",
    "have", "has", "had", "do", "does", "did", "will", "would", "should", "could",
    "can", "may", "might", "must", "shall", "i", "we", "you", "they", "it", "my",
    "our", "your", "their", "this", "that", "these", "those", "not", "no", "need",
    "want", "build", "make", "create", "website", "site", "web", "page", "pages",
    "app", "store", "shop", "online", "customers", "users", "clients", "business",
    "design", "modern", "logo", "photos", "images", "text", "content", "menu",
    "order", "orders", "book", "booking", "form", "contact", "email", "pay",
    "payment", "payments", "cart", "checkout", "price", "prices", "budget",
    "deadline", "launch", "week", "weeks", "month", "months", "day", "days",
    "quickly", "fast", "soon", "maybe", "like", "able", "send", "add", "show",
    "about", "home", "help", "please", "thanks", "hello", "hi", "looking", "help",
    "sell", "cakes", "bakery", "restaurant", "portfolio", "blog", "service",
    "services", "products", "product", "delivery", "collection", "local", "new",
    "update", "redesign", "also", "just", "very", "more", "some", "all", "can't",
    "don't", "won't", "i'll", "we'll", "it's", "that's", "what", "when", "where",
    "how", "who", "which", "so", "up", "out", "into", "over", "only", "there",
    "here", "then", "than", "yes", "yet", "still", "already", "next", "after",
    "before", "during", "around", "include", "includes", "features", "feature",
    "mobile", "desktop", "responsive", "hosting", "domain", "gallery", "video",
})

# High-frequency non-English Latin-script stopwords to catch common Spanish/French/German/Portuguese/etc.
_FOREIGN_LATIN_STOPWORDS = frozenset({
    "el", "la", "los", "las", "una", "uno", "necesito", "quiero", "para", "con",
    "por", "que", "como", "muy", "página", "sitio", "clientes", "también", "pero",
    "nous", "vous", "avec", "pour", "dans", "une", "des", "les", "est", "sont",
    "besoin", "voudrais", "site", "merci", "bonjour", "plus", "pas", "faire",
    "ich", "und", "für", "mit", "eine", "einen", "ein", "nicht", "brauche",
    "möchte", "bitte", "danke", "sehr", "der", "die", "das", "aber", "kann",
    "preciso", "quero", "uma", "com", "não", "para", "olá", "obrigado",
    "vorrei", "ciao", "grazie", "della", "sono", "voglio", "pagina", "bisa",
    "saya", "untuk", "dengan", "yang", "tidak", "ingin", "dan", "halo",
    "mujhe", "chahiye", "hai", "aur", "nahi", "karna", "banana", "mera", "meri",
    "ke", "liye", "hum", "aap", "kaise", "kya", "bhai", "dost", "jaldi",
})

_KEYBOARD_MASH_RE = re.compile(
    r"(asdf|sdfg|dfgh|fghj|ghjk|hjkl|qwer|wert|erty|rtyu|tyui|yuio|uiop|zxcv|xcvb|cvbn|vbnm){2,}",
    re.IGNORECASE,
)
_REPEATED_CHAR_RE = re.compile(r"(.)\1{4,}", re.IGNORECASE)
_WORD_RE = re.compile(r"[A-Za-zÀ-ÖØ-öø-ÿ]+(?:'[A-Za-z]+)?")


@dataclass(frozen=True)
class ValidationErrorInfo:
    code: str
    message: str


def _is_non_latin_letter(ch: str) -> bool:
    code = ord(ch)
    if not ch.isalpha():
        return False
    # Basic Latin + Latin-1 Supplement + Latin Extended-A/B
    return code > 0x024F


def _vowel_ratio(word: str) -> float:
    letters = [c.lower() for c in word if c.isalpha()]
    if not letters:
        return 0.0
    vowels = sum(1 for c in letters if c in "aeiouy")
    return vowels / len(letters)


def validate_request_text(text: str, max_chars: int = MAX_CHARS, min_chars: int = MIN_CHARS) -> ValidationErrorInfo | None:
    """Return a clear ValidationErrorInfo if input is unusable, else None."""
    if text is None or not isinstance(text, str):
        return ValidationErrorInfo(
            code="empty",
            message="Please paste a client project request before analysing.",
        )

    cleaned = text.strip()
    if not cleaned:
        return ValidationErrorInfo(
            code="empty",
            message="Please paste a client project request before analysing.",
        )

    if len(cleaned) > max_chars:
        return ValidationErrorInfo(
            code="too_long",
            message=(
                f"This message is {len(cleaned):,} characters, which is over the {max_chars:,}-character limit. "
                "Please trim signatures, old email threads, or unrelated text and try again."
            ),
        )

    if len(cleaned) < min_chars:
        return ValidationErrorInfo(
            code="too_short",
            message=(
                f"This message is too short ({len(cleaned)} characters). "
                "Please paste at least one full sentence describing what the client wants."
            ),
        )

    # Check non-English scripts first (Devanagari, Cyrillic, Arabic, CJK, etc.)
    all_letters = [ch for ch in cleaned if ch.isalpha()]
    if not all_letters:
        return ValidationErrorInfo(
            code="gibberish",
            message="This input does not contain readable words. Please paste a written project request in English.",
        )

    non_latin_count = sum(1 for ch in all_letters if _is_non_latin_letter(ch))
    if non_latin_count / len(all_letters) >= 0.25:
        return ValidationErrorInfo(
            code="non_english",
            message=(
                "BriefReady currently supports English project requests only. "
                "Please translate the message into English (removing personal details first) and try again."
            ),
        )

    # Check symbol/digit dominance
    alnum_spaces = sum(1 for ch in cleaned if ch.isalnum() or ch.isspace() or ch in ".,!?;:'\"-()")
    if len(cleaned) > 0 and (len(all_letters) / len(cleaned)) < 0.45:
        return ValidationErrorInfo(
            code="gibberish",
            message="This text looks mostly like numbers, symbols, or code rather than a client request. Please paste the message in plain English.",
        )
    if alnum_spaces / len(cleaned) < 0.70:
        return ValidationErrorInfo(
            code="gibberish",
            message="This text contains too many unusual symbols to analyse reliably. Please paste plain text.",
        )

    words = _WORD_RE.findall(cleaned)
    if len(words) < 3:
        return ValidationErrorInfo(
            code="too_short",
            message="Please paste at least a short sentence (3 or more words) describing the project.",
        )

    # Repeated characters or keyboard mashing
    if _REPEATED_CHAR_RE.search(cleaned):
        return ValidationErrorInfo(
            code="gibberish",
            message="This input contains repeated random characters and looks like gibberish. Please paste a real client request.",
        )

    mash_matches = sum(1 for w in words if _KEYBOARD_MASH_RE.search(w))
    if mash_matches >= 1 and mash_matches / len(words) >= 0.25:
        return ValidationErrorInfo(
            code="gibberish",
            message="This text looks like keyboard mashing rather than a client request. Please paste a real message.",
        )

    lower_words = [w.lower() for w in words]
    # Vowel check for gibberish words (e.g., "xkcd qwrty zxcvb bnmjk")
    long_alpha_words = [w for w in lower_words if len(w) >= 4]
    if long_alpha_words:
        vowelless = sum(1 for w in long_alpha_words if _vowel_ratio(w) < 0.15)
        if vowelless / len(long_alpha_words) >= 0.5:
            return ValidationErrorInfo(
                code="gibberish",
                message="This text does not look like readable English words. Please paste a real project request.",
            )

    english_hits = sum(1 for w in lower_words if w in _COMMON_ENGLISH_WORDS)
    foreign_hits = sum(1 for w in lower_words if w in _FOREIGN_LATIN_STOPWORDS)

    # Note: words like "site", "para", "menu" can overlap slightly; require strong foreign signal
    if foreign_hits >= 2 and foreign_hits > english_hits:
        return ValidationErrorInfo(
            code="non_english",
            message=(
                "This request appears to be written in a language other than English. "
                "BriefReady currently supports English requests only — please paste an English version."
            ),
        )

    # If the text has accents typical of Romance/European languages and almost no English hits
    accented_chars = sum(1 for ch in all_letters if 0x00C0 <= ord(ch) <= 0x024F)
    if accented_chars >= 2 and english_hits <= 1:
        return ValidationErrorInfo(
            code="non_english",
            message=(
                "This request appears to be written in a language other than English. "
                "BriefReady currently supports English requests only — please paste an English version."
            ),
        )

    # Catch random pronounceable gibberish (e.g., "blorf snargle flim flam quox pelt")
    if len(words) >= 4 and english_hits == 0:
        return ValidationErrorInfo(
            code="gibberish",
            message="This input does not look like a readable English project request. Please check the text and try again.",
        )

    if len(words) >= 7 and (english_hits / len(words)) < 0.15:
        return ValidationErrorInfo(
            code="gibberish",
            message="We could not recognise enough plain English words in this text. Please paste a clear client request.",
        )

    return None
