#!/usr/bin/env python3
"""Build the theme-explorer HTML report, CSV export, and unmapped-signals
review file from a themes.json dataset.

Usage:
    python build_report.py path/to/themes.json [-o OUT_DIR] [--transcripts-dir DIR]

Deterministic: the same themes.json always produces the same
report.html / signals.csv / unmapped-signals.md. All scoring formulas live
in compute_model() — see references/scoring-rubric.md for what they mean.
"""
import argparse
import csv
import json
import re
import sys
from pathlib import Path

VALID_SEVERITIES = {1, 3, 5}
VALID_SCALES = {"severity", "strength"}
SKILL_ROOT = Path(__file__).resolve().parent.parent
DATA_MARKER = "/*__THEME_DATA__*/null"


def normalise_ws(s):
    return re.sub(r"\s+", " ", s).strip()


def load_data(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def schema_validate(data):
    """Validate against references/themes.schema.json if the optional
    jsonschema package is installed. Never a hard dependency — the manual
    checks in validate() below always run regardless."""
    schema_path = SKILL_ROOT / "references" / "themes.schema.json"
    try:
        import jsonschema
    except ImportError:
        print("INFO: jsonschema package not installed - skipping JSON Schema validation "
              "(the checks in validate() below still run)", file=sys.stderr)
        return
    schema = json.loads(schema_path.read_text(encoding="utf-8"))
    try:
        jsonschema.validate(data, schema)
    except jsonschema.ValidationError as e:
        print(f"ERROR: schema validation failed: {e.message} (at {'/'.join(str(p) for p in e.path)})",
              file=sys.stderr)
        sys.exit(1)


def validate(data, transcripts_dir=None):
    """Hand-written checks beyond JSON Schema structure. Returns (errors, warnings)."""
    errors = []
    warnings = []

    scale = data["meta"].get("scale", "severity")
    if scale not in VALID_SCALES:
        errors.append(f"meta.scale '{scale}' is not valid (must be 'severity' or 'strength')")

    theme_labels = {t["label"] for t in data["themes"]}
    interview_ids = {i["interview_id"] for i in data["interviews"]}
    seen_signal_ids = set()

    for s in data["signals"]:
        sid = s["signal_id"]
        if sid in seen_signal_ids:
            errors.append(f"duplicate signal_id: {sid}")
        seen_signal_ids.add(sid)

        if s["interview_id"] not in interview_ids:
            errors.append(f"{sid}: unknown interview_id '{s['interview_id']}'")

        labels = s.get("themes", [])
        unmapped = bool(s.get("unmapped"))
        if unmapped and labels:
            errors.append(f"{sid}: marked unmapped but has themes {labels}")
        if not unmapped and not labels:
            errors.append(f"{sid}: no themes and not marked unmapped")
        for label in labels:
            if label not in theme_labels:
                errors.append(f"{sid}: theme '{label}' is not in the taxonomy")
        if not s.get("quote", "").strip():
            errors.append(f"{sid}: empty quote")

    # cell_scores <-> signals must match exactly: every (interview, theme)
    # pair that signals reference must have one cell score, and vice versa.
    signal_cells = set()
    for s in data["signals"]:
        for label in s.get("themes", []):
            signal_cells.add((s["interview_id"], label))

    cell_score_keys = set()
    for cs in data["cell_scores"]:
        key = (cs["interview_id"], cs["theme"])
        if key in cell_score_keys:
            errors.append(f"duplicate cell_scores entry for {key}")
        cell_score_keys.add(key)

        if cs["interview_id"] not in interview_ids:
            errors.append(f"cell_scores {key}: unknown interview_id")
        if cs["theme"] not in theme_labels:
            errors.append(f"cell_scores {key}: theme not in taxonomy")
        if cs["score"] not in VALID_SEVERITIES:
            errors.append(f"cell_scores {key}: invalid score {cs['score']} (must be 1, 3 or 5)")
        if not cs.get("rationale", "").strip():
            errors.append(f"cell_scores {key}: missing rationale")
        if key not in signal_cells:
            errors.append(f"cell_scores {key}: no signals are tagged with this interview/theme pair")

    for key in signal_cells - cell_score_keys:
        errors.append(f"signals exist for {key} but there is no matching cell_scores entry")

    if transcripts_dir:
        iv_by_id = {i["interview_id"]: i for i in data["interviews"]}
        for s in data["signals"]:
            iv = iv_by_id.get(s["interview_id"])
            if not iv:
                continue
            fp = Path(transcripts_dir) / iv["source_file"]
            if not fp.exists():
                warnings.append(f"transcript not found, skipped verbatim check: {fp}")
                continue
            text = normalise_ws(fp.read_text(encoding="utf-8"))
            if normalise_ws(s["quote"]) not in text:
                errors.append(f"{s['signal_id']}: quote not found verbatim in {iv['source_file']}")
    else:
        warnings.append("no --transcripts-dir given: skipped verbatim quote verification")

    return errors, warnings


def compute_model(data):
    """The one place the scoring formulas live. See references/scoring-rubric.md."""
    cells = {}  # (interview_id, theme) -> {interview_id, theme, score, rationale, signals: [...]}
    for s in data["signals"]:
        for label in s.get("themes", []):
            key = (s["interview_id"], label)
            c = cells.setdefault(key, {
                "interview_id": s["interview_id"], "theme": label,
                "score": 0, "rationale": "", "signals": [],
            })
            c["signals"].append(s)

    for cs in data["cell_scores"]:
        key = (cs["interview_id"], cs["theme"])
        if key in cells:
            cells[key]["score"] = cs["score"]
            cells[key]["rationale"] = cs.get("rationale", "")

    for c in cells.values():
        c["signals"].sort(key=lambda s: s["signal_id"])

    scores = {}
    for t in data["themes"]:
        label = t["label"]
        mine = [c for c in cells.values() if c["theme"] == label]
        total = sum(c["score"] for c in mine)
        scores[label] = {
            "score": total,
            "mentions": len(mine),
            "avg": round(total / len(mine), 2) if mine else 0,
            "quotes": sum(len(c["signals"]) for c in mine),
        }

    # Theme Score desc -> mentions desc -> label A-Z (see scoring-rubric.md)
    sorted_labels = sorted(
        (t["label"] for t in data["themes"]),
        key=lambda l: (-scores[l]["score"], -scores[l]["mentions"], l),
    )
    max_score = max([1] + [scores[l]["score"] for l in sorted_labels])
    mapped = sum(1 for s in data["signals"] if s.get("themes"))
    unmapped = [s for s in data["signals"] if s.get("unmapped")]

    return cells, scores, sorted_labels, max_score, mapped, unmapped


def build_embedded_data(data, cells, scores, sorted_labels, max_score, mapped):
    interviews_out = [
        {
            "id": i["interview_id"],
            "name": i.get("participant", i["interview_id"]),
            "role": i.get("role", ""),
            "file": i.get("source_file", ""),
        }
        for i in data["interviews"]
    ]

    cells_out = {}
    for (iid, label), c in cells.items():
        quotes = []
        for s in c["signals"]:
            tags = [l for l in s.get("themes", []) if l != label]
            quotes.append({
                "id": s["signal_id"], "interview_id": iid,
                "ref": s["source_ref"], "quote": s["quote"], "tags": tags,
            })
        cells_out[f"{iid}|{label}"] = {
            "interview_id": iid, "theme": label,
            "score": c["score"], "rationale": c["rationale"],
            "count": len(c["signals"]), "quotes": quotes,
        }

    definitions = {t["label"]: t["definition"] for t in data["themes"]}

    meta = dict(data["meta"])
    # Never embed an absolute local path (it can contain a user name): keep the folder name only.
    folder = str(meta.get("source_folder", ""))
    if folder and (Path(folder).is_absolute() or folder.startswith(("/", "\\")) or ":" in folder[:3]):
        meta["source_folder"] = Path(folder).name
    meta.setdefault("scale", "severity")
    return {
        "meta": meta,
        "interviews": interviews_out,
        "themes": data["themes"],
        "definitions": definitions,
        "cells": cells_out,
        "scores": scores,
        "sortedLabels": sorted_labels,
        "maxScore": max_score,
        "mappedCount": mapped,
    }


def inject(template_html, embedded):
    payload = json.dumps(embedded, ensure_ascii=False)
    # Defuse "</script>" (or any "</") inside quoted text so it can't close
    # the template's <script> tag early.
    payload = payload.replace("</", "<\\/")
    if DATA_MARKER not in template_html:
        raise SystemExit(f"Template placeholder not found: {DATA_MARKER}")
    return template_html.replace(DATA_MARKER, payload)


def write_text(path, text):
    # Always LF line endings, whatever the OS.
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def write_csv(data, cells, path):
    score_col = data["meta"].get("scale", "severity")
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["signal_id", "interview_id", "themes", score_col, "quote", "source_ref", "unmapped"])
        for s in data["signals"]:
            labels = s.get("themes", [])
            severities = []
            for label in labels:
                c = cells.get((s["interview_id"], label))
                severities.append(str(c["score"]) if c else "")
            w.writerow([
                s["signal_id"], s["interview_id"], ";".join(labels), ";".join(severities),
                s["quote"], s["source_ref"], bool(s.get("unmapped")),
            ])


def write_unmapped(data, unmapped, path):
    iv_lookup = {i["interview_id"]: i for i in data["interviews"]}
    lines = [
        "# Unmapped signals — needs review", "",
        f"{len(unmapped)} signal(s) did not fit any theme in the confirmed taxonomy. "
        "Kept here for review; never silently dropped.", "",
    ]
    by_interview = {}
    for s in unmapped:
        by_interview.setdefault(s["interview_id"], []).append(s)
    for iid in sorted(by_interview):
        iv = iv_lookup.get(iid, {})
        who = iv.get("participant")
        lines.append(f"## {who} ({iid})" if who else f"## {iid}")
        for s in by_interview[iid]:
            lines.append(f"- **{s['signal_id']}** ({s['source_ref']}): \"{s['quote']}\"")
        lines.append("")
    write_text(path, "\n".join(lines))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("data", help="Path to themes.json")
    ap.add_argument("-o", "--out-dir", default=".", help="Output directory (default: current directory)")
    ap.add_argument("--transcripts-dir", help="Optional: folder of source transcripts, to verify quotes verbatim")
    ap.add_argument("--template", default=None, help="Override path to report-template.html")
    args = ap.parse_args()

    data = load_data(args.data)
    schema_validate(data)
    errors, warnings = validate(data, args.transcripts_dir)

    for w in warnings:
        print(f"WARNING: {w}", file=sys.stderr)
    if errors:
        for e in errors:
            print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)

    cells, scores, sorted_labels, max_score, mapped, unmapped = compute_model(data)
    embedded = build_embedded_data(data, cells, scores, sorted_labels, max_score, mapped)

    template_path = Path(args.template) if args.template else SKILL_ROOT / "assets" / "report-template.html"
    template_html = template_path.read_text(encoding="utf-8")
    out_html = inject(template_html, embedded)

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    report_path = out_dir / "report.html"
    csv_path = out_dir / "signals.csv"
    write_text(report_path, out_html)
    write_csv(data, cells, csv_path)

    unmapped_path = None
    stale = out_dir / "unmapped-signals.md"
    if unmapped:
        unmapped_path = stale
        write_unmapped(data, unmapped, unmapped_path)
    elif stale.exists():
        stale.unlink()  # a previous run left one; this run has nothing unmapped

    if data["meta"].get("focus"):
        print(f"Focus: {data['meta']['focus']}")
    n = len(data["interviews"])
    print(f"Interviews: {n}" if n != 1 else "Interviews: 1")
    print(f"Signals: {len(data['signals'])}  (mapped: {mapped}, unmapped: {len(unmapped)})")
    print(f"Themes: {len(data['themes'])}")
    print("Top 5 themes by score:")
    for label in sorted_labels[:5]:
        s = scores[label]
        print(f"  {s['score']:>3}  {label}  ({s['mentions']} interviews, {s['quotes']} quotes)")

    written = [str(report_path), str(csv_path)]
    if unmapped_path:
        written.append(str(unmapped_path))
    print("\nWrote: " + ", ".join(written))


if __name__ == "__main__":
    main()
