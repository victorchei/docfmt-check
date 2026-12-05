"""What the page asks of the entry point inside the browser; every answer is JSON."""
import json
from pathlib import Path

from docfmt_ztu import check, contract, describe, profiles, read_config

COMMENTS, REPORT = "comments.docx", "report.html"


def said(answer) -> str:
    return json.dumps(answer, ensure_ascii=False)


def presets() -> str:
    return said(profiles())


def capability() -> str:
    return said(contract()["browser"])


def about(preset: str, level: str, config: str = "") -> str:
    if not config:
        return said(describe(preset, level=level or None))
    try:
        loaded = read_config(Path(config))
    except ValueError as error:
        return said({"exit_code": 1, "error": str(error)})
    return said(describe(config=loaded, level=level or None))


def run(docx: str, preset: str, level: str, folder: str, config: str = "") -> str:
    out = Path(folder)
    out.mkdir(parents=True, exist_ok=True)
    for name in (COMMENTS, REPORT):
        (out / name).unlink(missing_ok=True)
    try:
        named = {"config": read_config(Path(config))} if config else {"profile": preset}
    except ValueError as error:
        return said({"exit_code": 1, "error": str(error), "findings": []})
    return said(check(Path(docx), level=level or None, render=False, comments=out / COMMENTS, html=out / REPORT, **named))
