from abc import ABC, abstractmethod
from typing import Any

from bs4 import BeautifulSoup
from pydantic import BaseModel, Field


class RuleResult(BaseModel):
    rule_id: str
    category: str
    passed: bool
    deduction: int = Field(ge=0)
    message: str
    details: dict[str, Any] = Field(default_factory=dict)


class BaseRule(ABC):
    rule_id: str
    category: str
    max_deduction: int

    @abstractmethod
    def evaluate(self, soup: BeautifulSoup, response_meta: dict[str, Any]) -> RuleResult:
        """Evaluate this rule against the parsed page.

        Args:
            soup: BeautifulSoup object representing the fetched HTML.
            response_meta: Metadata about the HTTP response, e.g. status code,
                final URL, headers, and response time.

        Returns:
            RuleResult with pass/fail status and applied deduction.
        """
        raise NotImplementedError
