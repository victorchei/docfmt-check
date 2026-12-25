"""What the page asks of the entry point inside the browser; every answer is JSON."""
import json
import re
import zipfile
from pathlib import Path

from docfmt_ztu import (
    browser,
    check,
    contract,
    describe,
    placed,
    profiles,
    read_config,
    summarize,
)

COMMENTS, REPORT, RESULTS, BUNDLE = "comments.docx", "report.html", "results.json", "all.zip"
SUFFIX = " (перевірено)"
PDF_HEAD = b"%PDF-"
DOCX_ONLY = "Цей тип роботи перевіряється лише за документом Word (.docx)."
NUMBER = r"-?\d{1,4}(?:[.,]\d{1,2})?"
MEASURE = re.compile(rf"так|ні|по центру|за шириною|за лівим краєм|за правим краєм|{NUMBER}(?: ?× ?{NUMBER})? ?(?:мм|см|пт|%)")
NAMES = {COMMENTS: f"{SUFFIX}.docx", REPORT: " (звіт).html", RESULTS: " (знахідки).json", BUNDLE: " (результати).zip"}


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


def shareable(value: str) -> str:
    """The value only when a fixed vocabulary of formatting terms spells all of it; a report carries no text of the work."""
    return value if MEASURE.fullmatch(value) else ""


def shared(findings: list[dict]) -> list[dict]:
    return [{key: shareable(finding.get(key, "")) for key in ("expected", "actual")} for finding in findings]


def is_pdf(work: Path) -> bool:
    with work.open("rb") as stream:
        return stream.read(len(PDF_HEAD)) == PDF_HEAD


def run(docx: str, preset: str, level: str, folder: str, config: str = "", copy: bool = True) -> str:
    out = Path(folder)
    out.mkdir(parents=True, exist_ok=True)
    for name in NAMES:
        (out / name).unlink(missing_ok=True)
    try:
        named = {"config": read_config(Path(config))} if config else {"profile": preset}
    except ValueError as error:
        return said({"exit_code": 1, "error": str(error), "findings": []})
    measured = is_pdf(Path(docx))
    if measured and preset not in browser.PDF_PRESETS:
        return said({"exit_code": 1, "error": DOCX_ONLY, "findings": []})
    answer = check(Path(docx), level=level or None, render=False, comments=out / COMMENTS if copy and not measured else None,
                   html=None if measured else out / REPORT, **named)
    if "error" not in answer:
        answer["downloads"] = packed(out, answer, Path(docx).stem.replace(SUFFIX, ""))
        places = {"places": [], "rule_places": {}} if measured else placed(Path(docx), answer["findings"])
        answer["pdf"] = measured
        answer |= summarize(answer["findings"]) | places | {"shared": shared(answer["findings"])}
    return said(answer)


def packed(out: Path, answer: dict, stem: str) -> dict:
    """Write the findings as `check` answers without a copy, and one archive of every result; file -> download name."""
    findings = [{key: value for key, value in finding.items() if key != "comment_id"} for finding in answer["findings"]]
    (out / RESULTS).write_text(said(answer | {"findings": findings}), "utf-8")
    offered = {file: stem + ending for file, ending in NAMES.items() if (out / file).is_file()}
    with zipfile.ZipFile(out / BUNDLE, "w", zipfile.ZIP_DEFLATED) as bundle:
        for file, name in offered.items():
            bundle.write(out / file, name)
    return offered | {BUNDLE: stem + NAMES[BUNDLE]}
