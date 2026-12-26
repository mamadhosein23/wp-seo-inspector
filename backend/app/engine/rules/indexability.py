from urllib.parse import urljoin, urlparse, urlunparse

from bs4 import BeautifulSoup

from .base import BaseRule, RuleResult


def _normalize_url(url: str) -> str:
    """Normalize a URL for comparison: lowercase scheme/host, drop fragment
    and default ports, and strip a trailing slash from the path."""
    parsed = urlparse(url.strip())

    scheme = parsed.scheme.lower()
    host = (parsed.hostname or "").lower()
    port = parsed.port

    if (scheme == "http" and port == 80) or (scheme == "https" and port == 443):
        port = None

    netloc = host if port is None else f"{host}:{port}"
    path = parsed.path
    if path != "/" and path.endswith("/"):
        path = path.rstrip("/")

    return urlunparse((scheme, netloc, path, "", parsed.query, ""))


class CanonicalTagRule(BaseRule):
    rule_id = "INDEX_01"
    category = "Indexability"
    max_deduction = 15

    def evaluate(self, soup: BeautifulSoup, response_meta: dict) -> RuleResult:
        # `rel` may be a string or a list of tokens depending on the parser;
        # normalize both, case-insensitively, and support multi-token values
        # such as rel="canonical alternate".
        canonicals = []
        for link in soup.find_all("link", href=True):
            rel = link.get("rel")
            if not rel:
                continue
            tokens = rel if isinstance(rel, list) else rel.split()
            if any(token.lower() == "canonical" for token in tokens):
                href = (link.get("href") or "").strip()
                if href:
                    canonicals.append(href)

        if not canonicals:
            return RuleResult(
                rule_id=self.rule_id,
                category=self.category,
                passed=False,
                deduction=self.max_deduction,
                message="Canonical tag is missing or invalid.",
                details={"found": None, "count": 0},
            )

        if len(canonicals) > 1:
            return RuleResult(
                rule_id=self.rule_id,
                category=self.category,
                passed=False,
                deduction=self.max_deduction,
                message="Multiple canonical tags found.",
                details={"found": canonicals, "count": len(canonicals)},
            )

        requested = response_meta.get("url", "") or ""
        # Resolve relative canonicals (e.g. href="/page") against the requested URL.
        target = urljoin(requested, canonicals[0]) if requested else canonicals[0]

        if requested and _normalize_url(target) != _normalize_url(requested):
            return RuleResult(
                rule_id=self.rule_id,
                category=self.category,
                passed=False,
                deduction=self.max_deduction,
                message="Canonical tag does not match the requested URL.",
                details={
                    "canonical": target,
                    "requested_url": requested,
                    "matches_url": False,
                    "count": 1,
                },
            )

        return RuleResult(
            rule_id=self.rule_id,
            category=self.category,
            passed=True,
            deduction=0,
            message="Canonical tag present.",
            details={
                "canonical": target,
                "requested_url": requested,
                "matches_url": True,
                "count": 1,
            },
        )
