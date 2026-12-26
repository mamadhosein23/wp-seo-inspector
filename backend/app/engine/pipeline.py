import json
from collections.abc import AsyncGenerator

from bs4 import BeautifulSoup

from ..renderer import HybridRenderer
from ..rules.base import BaseRule
from ..rules.indexability import CanonicalTagRule


class AuditPipeline:
    def __init__(self, rules: list[BaseRule] | None = None):
        self.renderer = HybridRenderer()
        # افزودن بقیه رول‌ها به لیست
        self.rules: list[BaseRule] = rules if rules is not None else [CanonicalTagRule()]

    async def execute_stream(self, url: str) -> AsyncGenerator[str, None]:
        yield json.dumps({"step": "INIT", "message": f"Securing target: {url}"})

        try:
            html, status, headers = await self.renderer.fetch(url)
        except Exception as exc:
            yield json.dumps(
                {
                    "step": "ERROR",
                    "stage": "FETCH",
                    "message": str(exc),
                }
            )
            return

        yield json.dumps({"step": "FETCHED", "status": status})

        soup = BeautifulSoup(html, "lxml")
        results = []
        score = 100

        for rule in self.rules:
            try:
                res = rule.evaluate(
                    soup,
                    {"url": url, "status": status, "headers": headers},
                )
            except Exception as exc:
                # شکست یک rule نباید کل pipeline را متوقف کند.
                yield json.dumps(
                    {
                        "step": "RULE_ERROR",
                        "rule_id": getattr(rule, "rule_id", "UNKNOWN"),
                        "message": str(exc),
                    }
                )
                continue

            data = res.model_dump()
            results.append(data)

            if not res.passed:
                # کسر امتیاز هیچ‌وقت از max_deduction همان rule بیشتر نشود.
                deduction = min(res.deduction, getattr(rule, "max_deduction", res.deduction))
                score = max(0, score - deduction)

            yield json.dumps({"step": "RULE_EVALUATED", "data": data})

        yield json.dumps(
            {
                "step": "COMPLETE",
                "score": score,
                "results": results,
            }
        )
