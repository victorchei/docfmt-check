"""What the page asks of the entry point inside the browser; every answer is JSON."""
import json
from pathlib import Path

from docfmt_ztu import check, contract, describe, profiles

COMMENTS, REPORT = "comments.docx", "report.html"


def said(answer) -> str:
    return json.dumps(answer, ensure_ascii=False)


def presets() -> str:
    return said(profiles())


def capability() -> str:
    return said(contract()["browser"])


def about(preset: str, level: str) -> str:
    return said(describe(preset, level=level or None))


def run(docx: str, preset: str, level: str, folder: str) -> str:
    out = Path(folder)
    out.mkdir(parents=True, exist_ok=True)
    for name in (COMMENTS, REPORT):
        (out / name).unlink(missing_ok=True)
    return said(check(Path(docx), profile=preset, level=level or None, render=False, comments=out / COMMENTS, html=out / REPORT))
