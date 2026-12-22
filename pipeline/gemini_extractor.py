"""Structured literature extraction via Gemini Free Tier + offline regex fallback.

Strict separation of duties (ADR-002):
- Uses temperature=0.0 and JSON schema enforcement on Google AI Studio Free Tier.
- Never sets up billing / never performs verification math or RCS scoring.
- Extracts ONLY candidate numeric attributes plus verbatim evidence_quote spans.
- Falls back deterministically to offline regex NLP when GEMINI_API_KEY is absent.
"""

from __future__ import annotations

import json
import os
import re
from typing import Any, Optional

import httpx

GEMINI_ENDPOINT_TEMPLATE = (
    "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
)

CANDIDATE_JSON_SCHEMA: dict[str, Any] = {
    "type": "OBJECT",
    "properties": {
        "numeric_value_str": {"type": "STRING"},
        "numeric_value": {"type": "NUMBER"},
        "functional_unit": {"type": "STRING"},
        "ci_lower": {"type": "NUMBER"},
        "ci_upper": {"type": "NUMBER"},
        "sample_size_n": {"type": "INTEGER"},
        "has_dispersion": {"type": "BOOLEAN"},
        "has_functional_unit": {"type": "BOOLEAN"},
        "evidence_quote": {"type": "STRING"},
    },
    "required": [
        "numeric_value_str",
        "numeric_value",
        "has_dispersion",
        "has_functional_unit",
        "evidence_quote",
    ],
}

EF_REGEX = re.compile(
    r"(?P<quote>[^.!?]*?(?P<val>\d+\.\d+|\d+)\s*(?P<unit>t\s*CO2e\s*/\s*t|kg\s*CO2e\s*/\s*kg|g\s*CO2e\s*/\s*kWh)[^.!?]*[.!?]?)",
    flags=re.IGNORECASE,
)
CI_REGEX = re.compile(
    r"95%\s*CI\s*[:\[]?\s*(?P<lo>\d+\.\d+|\d+)\s*(?:to|–|-|,)\s*(?P<hi>\d+\.\d+|\d+)",
    flags=re.IGNORECASE,
)
N_REGEX = re.compile(r"\bn\s*=\s*(?P<n>\d+)\b", flags=re.IGNORECASE)


def extract_offline_regex(raw_text: str) -> dict[str, Any]:
    """Deterministic zero-network NLP extraction fallback."""
    ef_match = EF_REGEX.search(raw_text)
    if not ef_match:
        return {
            "extractor": "offline_regex_nlp",
            "numeric_value_str": "",
            "numeric_value": 0.0,
            "functional_unit": None,
            "ci_lower": None,
            "ci_upper": None,
            "sample_size_n": 0,
            "has_dispersion": False,
            "has_functional_unit": False,
            "evidence_quote": "",
        }

    quote = ef_match.group("quote").strip()
    val_str = ef_match.group("val")
    unit = ef_match.group("unit").replace(" ", "")
    ci_match = CI_REGEX.search(raw_text)
    n_match = N_REGEX.search(raw_text)
    has_disp = bool(ci_match or re.search(r"\b(SD|SE|±|std\.?\s*dev)\b", raw_text, flags=re.IGNORECASE))

    return {
        "extractor": "offline_regex_nlp",
        "numeric_value_str": val_str,
        "numeric_value": float(val_str),
        "functional_unit": unit,
        "ci_lower": float(ci_match.group("lo")) if ci_match else None,
        "ci_upper": float(ci_match.group("hi")) if ci_match else None,
        "sample_size_n": int(n_match.group("n")) if n_match else 0,
        "has_dispersion": has_disp,
        "has_functional_unit": bool(unit),
        "evidence_quote": quote,
    }


def extract_candidate(
    raw_text: str,
    api_key: Optional[str] = None,
    model: Optional[str] = None,
    timeout_s: float = 15.0,
) -> dict[str, Any]:
    """Extract candidate emission factor attributes with mandatory verbatim evidence_quote."""
    key = api_key if api_key is not None else os.getenv("GEMINI_API_KEY", "")
    model_name = model or os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

    if not key:
        return extract_offline_regex(raw_text)

    url = GEMINI_ENDPOINT_TEMPLATE.format(model=model_name)
    prompt = (
        "Extract the single primary empirical emission factor reported in the passage below. "
        "Copy the exact numeric string as written and copy evidence_quote verbatim as a substring "
        "of the passage. Do NOT compute scores, conversions, or invent missing confidence bounds.\n\n"
        f"PASSAGE:\n{raw_text}"
    )
    body = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.0,
            "responseMimeType": "application/json",
            "responseSchema": CANDIDATE_JSON_SCHEMA,
        },
    }
    try:
        with httpx.Client(timeout=timeout_s) as client:
            resp = client.post(url, params={"key": key}, json=body)
            if resp.status_code == 429:
                # Zero billing fallback: downgrade cleanly to offline regex
                res = extract_offline_regex(raw_text)
                res["fallback_reason"] = "GEMINI_HTTP_429_FREE_QUOTA"
                return res
            resp.raise_for_status()
            text_out = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(text_out)
            parsed["extractor"] = f"gemini_free_tier:{model_name}"
            return parsed
    except (httpx.HTTPError, KeyError, IndexError, json.JSONDecodeError) as exc:
        res = extract_offline_regex(raw_text)
        res["fallback_reason"] = str(exc)
        return res
