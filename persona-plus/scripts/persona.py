#!/usr/bin/env python3
"""Persona+ 1.0: keep an evidence-backed persona in a folder of plain files.

A persona folder holds:
  PERSONA.md    for agents using the persona (design, copy, priorities): story and every claim with status and evidence IDs
  RESEARCH.md   everything behind it: studies, evidence quotes, research plan, image prompts, change log
  persona.html  for people: two screens (the persona, its two worst moments), generated from both
  AGENTS.md     what goes where and the rules for agents (written once by `new`)
  img/          images, for people
Every command takes the persona folder (or a path to a file in it).

  python persona.py new      <folder> [--author NAME] [--batch TEXT] [--force]
                             turn drafted PERSONA.md + RESEARCH.md into a full persona folder
  python persona.py build    <folder> [--summary TEXT --author NAME]
                             check, recompute statuses, rewrite both files canonically, regenerate persona.html
  python persona.py check    <folder>                      contract violations and quotes not found in the research files; exit 1 on any ERROR (writes nothing)
  python persona.py review   <folder>                      weak spots: guesses, single source, contradictions, gaps
  python persona.py proposal <folder> <proposal.json>      preview a change proposal
  python persona.py apply    <folder> <proposal.json> --accept all|C1,C3 --approved-by NAME [--summary TEXT]
  python persona.py scan     <folder>                      files in the research folders not read yet
  python persona.py next-id  <folder> <CTX|JOB|OUT|FEEL|BEH|PAIN|MOM|EV|S|RQ>
  python persona.py prompts  <folder> [IMG-ID]             full image prompts to paste into an image tool
  python persona.py png      <folder> [--out DIR] [--browser PATH]   PNGs of the two screens (1600x900) via a headless browser

Standard library only. The contract is in references/file-format.md.
"""
__version__ = "1.0.0"

import copy
import datetime as dt
import hashlib
import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

SCHEMA = "persona-plus/3"
PROPOSAL_SCHEMA = "persona-plus-proposal/3"
SKILL_DIR = Path(__file__).resolve().parent.parent
HTML_TEMPLATE = SKILL_DIR / "assets" / "persona-template.html"
AGENTS_TEMPLATE = SKILL_DIR / "assets" / "AGENTS-template.md"

CODES = {"JOB": "job", "OUT": "job", "FEEL": "job", "PAIN": "pains", "MOM": "moments", "BEH": "behaviours", "CTX": "context"}
CLAIM_SECTIONS = ["job", "pains", "moments", "behaviours", "context"]
HEADINGS = {
    "story": "Story", "job": "Job & goals", "pains": "Pains", "moments": "Pain moments", "behaviours": "Behaviours",
    "context": "Context", "related": "Related personas", "retired": "Retired claims", "studies": "Studies",
    "evidence": "Evidence", "research": "Plan", "images": "Images", "log": "Change log",
}
HEAD_KEYS = {v.lower(): k for k, v in HEADINGS.items()}
JOB_SUBS = [("JOB", "Main job"), ("OUT", "Desired outcomes"), ("FEEL", "How they want to feel")]
STATUSES = ("guess", "signal", "confirmed")
EV_TYPES = {"interview", "ticket", "analytics", "survey", "sales_call", "usability_test", "review", "social", "other"}
IMG_KINDS = ("portrait", "scene", "pov")
SRC_STATES = {"have", "partial", "missing", "planned"}
PRIORITIES = {"high", "medium", "low"}
MODIFIABLE = {"statement", "basis", "term", "title", "scene", "pains"}
META_KEYS = ["schema", "id", "name", "title", "product", "segment", "decision", "access", "created", "updated", "hash"]
DEFAULT_ACCESS = "Internal working tool. Contains research data (names, verbatim quotes). Share only within the team."
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
ID_RE = re.compile(r"^(P\d+)-([A-Z]+)-(\d{2,})$")
NONE = ("", "—", "-", "none", "?")
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


# ---------------------------------------------------------------- io

def die(msg, code=2):
    print(f"ERROR {msg}")
    sys.exit(code)


def today():
    return dt.date.today().isoformat()


def read_text(p):
    return Path(p).read_text(encoding="utf-8-sig")


def write_text(p, s):
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(s)


def one_line(x, key=""):
    """Text from a proposal or the command line, safe for the one-line fields of the files (recursive)."""
    if isinstance(x, dict):
        return {k: one_line(v, k) for k, v in x.items()}
    if isinstance(x, list):
        return [one_line(v, key) for v in x]
    if not isinstance(x, str):
        return x
    x = " ".join(x.split())
    return x.replace(" · ", ", ") if key in ("source", "study", "date", "where", "type", "name", "when", "batch") else x


def under(folder, rel):
    """folder/rel with '..' collapsed, so long relative paths still resolve on Windows (MAX_PATH)."""
    return Path(os.path.normpath(os.path.join(os.path.abspath(folder), rel)))


# File types that are never research to read (renders, media, caches).
SKIP_EXT = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".mp4", ".mov", ".m4a", ".mp3", ".wav", ".webm",
            ".avi", ".zip", ".pyc", ".tmp", ".lnk", ".ds_store"}


def folder_of(arg):
    p = Path(arg)
    if p.is_file() or p.name.upper() == "PERSONA.MD":
        p = p.parent
    if not (p / "PERSONA.md").exists():
        die(f"no PERSONA.md in {p}")
    return p


def split_ids(s):
    return [x.strip() for x in re.split(r"[,\s]+", s or "") if x.strip() and x.strip() not in NONE]


def fmt_date(d):
    if not d or not DATE_RE.match(d):
        return ""
    y, m, dd = d.split("-")
    return f"{int(dd)} {MONTHS[int(m) - 1]} {y}"


# ---------------------------------------------------------------- parse PERSONA.md

def empty_data():
    return {
        "meta": {}, "story": {"text": "", "quote": None, "built_from": []}, "claims": [], "evidence": [], "studies": [],
        "images": {"character_sheet": "", "guardrails": "", "prompts": []},
        "research": {"sources": [], "backlog": [], "folders": [], "read": []}, "related": [], "log": [], "_errors": [],
    }


def dots(s):
    s = s.strip()
    if s.startswith("·"):
        s = s[1:].strip()
    return [x.strip() for x in s.split(" · ")] if s else []


def parse(text, d=None, fname="PERSONA.md"):
    d = d if d is not None else empty_data()
    E = d["_errors"].append
    lines = text.replace("\r\n", "\n").split("\n")
    i = 0
    if lines and lines[0].strip() == "---":
        j = 1
        while j < len(lines) and lines[j].strip() != "---":
            k, _, v = lines[j].partition(":")
            if k.strip():
                d["meta"][k.strip()] = v.strip()
            j += 1
        i = j + 1
    section, sub, cur = None, None, None
    story = []
    for n in range(i, len(lines)):
        ln, line = n + 1, lines[n]
        s = line.strip()
        if line.startswith("## "):
            section = HEAD_KEYS.get(s[3:].strip().lower())
            if section is None:
                E(f"{fname} line {ln}: unknown section '{s[3:].strip()}' (allowed: {', '.join(HEADINGS.values())})")
            sub, cur = None, None
            continue
        if section == "log":
            if line.startswith("### #"):
                d["log"].append([line])
            elif d["log"]:
                d["log"][-1].append(line)
            continue
        if line.startswith("# "):
            continue
        if line.startswith("### "):
            sub, cur = s[4:].strip().lower(), None
            continue
        if section is None or not s:
            continue
        if line.startswith(">"):
            continue  # generated notes for readers
        indented = line.startswith("  ")
        field = re.match(r"^\s{2,}- ([a-z ]+):\s*(.*)$", line) if indented else None

        if section == "story":
            m = re.match(r"^- (quote|built from):\s*(.*)$", line)
            if m and m.group(1) == "quote":
                q = re.match(r'^(EV-\d+)\s*·\s*(.*)$', m.group(2).strip())
                txt = (q.group(2) if q else m.group(2)).strip()
                if len(txt) >= 2 and txt[0] in "\"“" and txt[-1] in "\"”":
                    txt = txt[1:-1]
                d["story"]["quote"] = {"evidence": q.group(1) if q else "", "text": txt}
            elif m:
                d["story"]["built_from"] = split_ids(m.group(2))
            else:
                story.append(s)
            continue

        if section in CLAIM_SECTIONS or section == "retired":
            m = re.match(r"^- \*\*([^*]+)\*\*\s*(.*)$", line)
            if m:
                cur = {"id": m.group(1).strip(), "_heading": section, "_line": ln, "status": None, "verified": None,
                       "statement": "", "for": [], "against": [], "basis": "", "term": "", "title": "", "scene": "",
                       "pains": [], "override": None, "retired": None}
                parts = dots(m.group(2))
                if len(parts) >= 3 and parts[0] in STATUSES + NONE:
                    cur["status"] = parts[0] if parts[0] in STATUSES else None
                    cur["verified"] = parts[1] if DATE_RE.match(parts[1]) else None
                    cur["statement"] = " · ".join(parts[2:])
                else:
                    cur["statement"] = " · ".join(parts)
                idm = ID_RE.match(cur["id"])
                cur["code"] = idm.group(2) if idm else ""
                d["claims"].append(cur)
            elif field and cur is not None:
                k, v = field.group(1).strip(), field.group(2).strip()
                if k in ("for", "against", "pains"):
                    cur[k] = split_ids(v)
                elif k in ("basis", "term", "title", "scene"):
                    cur[k] = v
                elif k == "override":
                    o = re.match(r"^(\w+)\s+[—-]\s+(.*?)\s*\(by (.+?), (\d{4}-\d{2}-\d{2})\)$", v)
                    if o:
                        cur["override"] = {"status": o.group(1), "reason": o.group(2), "by": o.group(3), "date": o.group(4)}
                    else:
                        E(f"{fname} line {ln}: override must read '<status> — <reason> (by <name>, YYYY-MM-DD)'")
                elif k == "retired":
                    r = re.match(r"^(\d{4}-\d{2}-\d{2})\s+[—-]\s+(.*)$", v)
                    if r:
                        cur["retired"] = {"date": r.group(1), "reason": r.group(2)}
                    else:
                        E(f"{fname} line {ln}: retired must read 'YYYY-MM-DD — <reason>'")
                else:
                    E(f"{fname} line {ln}: unknown claim field '{k}'")
            else:
                E(f"{fname} line {ln}: unexpected line in {HEADINGS[section]}: {s[:70]}")
            continue

        if section == "studies":
            m = re.match(r"^- \*\*([^*]+)\*\*\s*(.*)$", line)
            if m:
                p = dots(m.group(2)) + ["", "", ""]
                cur = {"id": m.group(1).strip(), "type": p[0], "name": p[1], "when": " · ".join(x for x in p[2:] if x),
                       "who": "", "originals": "", "note": ""}
                d["studies"].append(cur)
            elif field and cur is not None and field.group(1).strip() in ("who", "originals", "note"):
                cur[field.group(1).strip()] = field.group(2).strip()
            else:
                E(f"{fname} line {ln}: unexpected line in Studies: {s[:70]}")
            continue

        if section == "evidence":
            m = re.match(r"^- \*\*([^*]+)\*\*\s*(.*)$", line)
            q = re.match(r"^\s{2,}>\s?(.*)$", line)
            if m:
                p = dots(m.group(2)) + ["", "", "", ""]
                cur = {"id": m.group(1).strip(), "study": p[0], "source": p[1], "date": p[2],
                       "where": " · ".join(x for x in p[3:] if x and x not in NONE), "quote": "", "note": "", "_line": ln}
                d["evidence"].append(cur)
            elif q and cur is not None:
                cur["quote"] = (cur["quote"] + " " + q.group(1).strip()).strip()
            elif field and cur is not None and field.group(1).strip() == "note":
                cur["note"] = field.group(2).strip()
            else:
                E(f"{fname} line {ln}: unexpected line in Evidence: {s[:70]}")
            continue

        if section == "images":
            g = re.match(r"^- (character sheet|guardrails):\s*(.*)$", line)
            m = re.match(r"^- \*\*([^*]+)\*\*\s*(.*)$", line)
            if g:
                d["images"]["character_sheet" if g.group(1) == "character sheet" else "guardrails"] = g.group(2).strip()
                cur = None
            elif m:
                p = dots(m.group(2)) + ["", "", ""]
                cur = {"id": m.group(1).strip(), "kind": p[0], "moment": p[1] if p[1] not in NONE else "",
                       "image": p[2] if p[2] not in NONE else "", "prompt": "", "outdated": False}
                d["images"]["prompts"].append(cur)
            elif field and cur is not None:
                k, v = field.group(1).strip(), field.group(2).strip()
                if k == "prompt":
                    cur["prompt"] = v
                elif k == "outdated":
                    cur["outdated"] = v.lower() in ("yes", "true")
                else:
                    E(f"{fname} line {ln}: unknown image field '{k}'")
            else:
                E(f"{fname} line {ln}: unexpected line in Images: {s[:70]}")
            continue

        if section == "research":
            m = re.match(r"^- \*\*([^*]+)\*\*\s*(.*)$", line)
            if sub == "backlog" and m:
                p = dots(m.group(2)) + ["", ""]
                cur = {"id": m.group(1).strip(), "priority": p[0], "question": " · ".join(x for x in p[1:] if x),
                       "settles": [], "method": ""}
                d["research"]["backlog"].append(cur)
            elif sub == "backlog" and field and cur is not None:
                k, v = field.group(1).strip(), field.group(2).strip()
                if k == "settles":
                    cur["settles"] = split_ids(v)
                elif k == "method":
                    cur["method"] = v
                else:
                    E(f"{fname} line {ln}: unknown backlog field '{k}'")
            elif sub == "sources" and line.startswith("- "):
                p = dots(line[2:]) + ["", ""]
                d["research"]["sources"].append({"type": p[0], "state": p[1], "note": " · ".join(x for x in p[2:] if x)})
            elif sub == "folders" and line.startswith("- "):
                d["research"]["folders"].append(line[2:].strip().strip("`"))
            elif sub == "read" and line.startswith("- "):
                p = dots(line[2:]) + [""]
                d["research"]["read"].append({"path": p[0].strip("`"), "date": p[1]})
            else:
                E(f"{fname} line {ln}: unexpected line in Plan{' / ' + sub if sub else ''}: {s[:70]}")
            continue

        if section == "related":
            if line.startswith("- "):
                p = dots(line[2:]) + ["", "", "", ""]
                d["related"].append({"persona": p[0], "title": p[1], "relation": p[2], "path": p[3]})
            else:
                E(f"{fname} line {ln}: unexpected line in Related personas: {s[:70]}")
    if story:
        d["story"]["text"] = " ".join(story).strip()
    return d


def load(folder):
    folder = Path(folder)
    try:
        texts = [read_text(folder / f) if (folder / f).exists() else None for f in ("PERSONA.md", "RESEARCH.md")]
    except UnicodeDecodeError:
        die("PERSONA.md and RESEARCH.md must be UTF-8 text")
    d = parse(texts[0])
    if texts[1] is not None:
        meta = dict(d["meta"])
        parse(texts[1], d, "RESEARCH.md")
        d["meta"] = meta
    else:
        d["_errors"].append("RESEARCH.md is missing (studies, evidence, plan, images, change log)")
    return d


# ---------------------------------------------------------------- model

def active(d):
    return [c for c in d["claims"] if not c.get("retired")]


def cmap(d):
    return {c["id"]: c for c in d["claims"]}


def emap(d):
    return {e["id"]: e for e in d["evidence"]}


def sources(evs):
    out = []
    for e in evs:
        s = (e.get("source") or "").strip()
        if s and s.lower() not in [x.lower() for x in out]:
            out.append(s)
    return out


def ev_of(d, c):
    em = emap(d)
    return [em[x] for x in c["for"] if x in em], [em[x] for x in c["against"] if x in em]


def rule_status(sup, con):
    if not sup:  # contradicting evidence alone never backs a claim
        return "guess"
    if len(sources(sup)) >= 3 and not con:
        return "confirmed"
    return "signal"


def sync(d):
    """Recompute status and verified date for every claim. Returns [(id, old, new)]."""
    changes = []
    for c in d["claims"]:
        sup, con = ev_of(d, c)
        st = rule_status(sup, con)
        if c.get("override") and c["override"].get("status") in STATUSES:
            st = c["override"]["status"]
        dates = [e["date"] for e in sup + con if DATE_RE.match(e.get("date") or "")]
        if c.get("status") and c["status"] != st:
            changes.append((c["id"], c["status"], st))
        c["status"] = st
        c["verified"] = max(dates) if dates else None
    return changes


def content_hash(d):
    keys = ["id", "statement", "for", "against", "basis", "term", "title", "scene", "pains", "override", "retired"]
    cl = sorted(({k: c.get(k) for k in keys} for c in d["claims"]), key=lambda x: x["id"])
    ev = sorted(({k: e.get(k) for k in ("id", "study", "source", "date", "where", "quote", "note")} for e in d["evidence"]),
                key=lambda x: x["id"])
    st = sorted(({k: s.get(k) for k in ("id", "type", "name", "when", "who", "originals", "note")} for s in d["studies"]),
                key=lambda x: x["id"])
    order = [[c["id"] for c in active(d) if c["code"] == k] for k in CODES]
    return hashlib.sha256(json.dumps([cl, ev, st, order], ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()[:16]


def next_num(ids, prefix):
    n = 0
    for i in ids:
        m = re.match(re.escape(prefix) + r"(\d+)$", i or "")
        if m:
            n = max(n, int(m.group(1)))
    return n + 1


def norm(s):
    s = str(s or "")
    for a, b in (("\u2019", "'"), ("\u2018", "'"), ("\u201c", '"'), ("\u201d", '"'), ("\u2014", "-"), ("\u2013", "-")):
        s = s.replace(a, b)
    return " ".join(s.split()).lower()


TEXT_EXT = {".md", ".txt", ".vtt", ".srt", ".csv", ".tsv", ".json"}


def same_source(a, b):
    """True when two source names look like one person or export written two ways ('Chloe A.' / 'I12 Chloe Adeyemi')."""
    ta, tb = re.findall(r"\w+", a.lower()), re.findall(r"\w+", b.lower())
    short_, long_ = sorted((ta, tb), key=len)
    if not short_ or a.lower() == b.lower():
        return False
    return all(any(t == x or (t.isalpha() and x.startswith(t)) for x in long_) for t in short_)


def words(s):
    return set(re.findall(r"[^\W_]+", s.lower()))


def research_text(p):
    s = read_text(p)
    if p.suffix.lower() in (".vtt", ".srt"):  # a sentence may run over several subtitle cues
        s = "\n".join(re.sub(r"<[^>]+>", "", x) for x in s.splitlines() if "-->" not in x and not x.strip().isdigit())
    return norm(s)


def quote_warnings(d, folder, extra=(), only=None):
    """Look up every quote in the readable research files (Plan > Read). Returns (warnings, checked, found).
    Where a file name matches the source's name, the quote should be in that file."""
    texts, skipped, out = [], 0, []
    for rel in dict.fromkeys([x["path"] for x in d["research"]["read"]] + list(extra)):
        p = under(folder, rel)
        if not p.exists():
            out.append(f"research file not found: {rel}")
        if p.suffix.lower() in TEXT_EXT and p.is_file():
            try:
                texts.append((words(p.stem), p.name, research_text(p)))
                continue
            except (OSError, UnicodeDecodeError):
                pass
        skipped += 1
    evs = [e for e in d["evidence"] if only is None or e["id"] in only]
    found = 0
    if texts:
        tail = f" ({plural(skipped, 'research file')} could not be searched)" if skipped else ""
        for e in evs:
            hits = [t for t in texts if norm(e["quote"]) and norm(e["quote"]) in t[2]]
            src = words(e["source"])
            best = max(len(src & t[0]) for t in texts)
            if hits:
                found += 1
                if best and all(len(src & t[0]) < best for t in hits):
                    out.append(f"{e['id']}: credited to {e['source']}, but the quote is in {hits[0][1]}")
            else:
                out.append(f"{e['id']}: quote not found word for word in the research files; check the original{tail}")
    names = {}
    for e in d["evidence"]:
        names.setdefault(e["study"], {}).setdefault(e["source"], None)
    for st, srcs in names.items():
        srcs = list(srcs)
        for i, a in enumerate(srcs):
            for b in srcs[i + 1:]:
                if same_source(a, b):
                    out.append(f"{st}: sources '{a}' and '{b}' look like the same one; they count as two")
    return out, len(evs) if texts else 0, found


# ---------------------------------------------------------------- write PERSONA.md

def counts(d):
    a = active(d)
    return {s: sum(1 for c in a if c["status"] == s) for s in STATUSES}, len(a)


def fmt_claim(c):
    out = [f"- **{c['id']}** · {c.get('status') or 'guess'} · {c.get('verified') or '—'} · {c['statement']}"]
    for k in ("title", "scene", "term"):
        if c.get(k):
            out.append(f"  - {k}: {c[k]}")
    if c.get("pains"):
        out.append("  - pains: " + ", ".join(c["pains"]))
    if c.get("for"):
        out.append("  - for: " + ", ".join(c["for"]))
    if c.get("against"):
        out.append("  - against: " + ", ".join(c["against"]))
    if c.get("basis"):
        out.append(f"  - basis: {c['basis']}")
    if c.get("override"):
        o = c["override"]
        out.append(f"  - override: {o['status']} — {o['reason']} (by {o['by']}, {o['date']})")
    if c.get("retired"):
        r = c["retired"]
        out.append(f"  - retired: {r['date']} — {r['reason']}")
    return out


def write_md(folder, d):
    m = d["meta"]
    st, n = counts(d)
    L = ["---"] + [f"{k}: {m.get(k, '')}" for k in META_KEYS] + ["---", ""]
    L += [f"# {m.get('id')} · {m.get('name')}: {m.get('title')}", ""]
    L += [
        "> The persona, for agents using it in design, copy or priorities. AGENTS.md says what lives where.",
        "> Status: guess = nothing supports it yet · signal = 1–2 sources, or contradicted · confirmed = 3+ sources, not contradicted. The date is that of the latest evidence.",
        "> Cite claim IDs. Treat guesses as assumptions. Quotes behind each EV- ID are in RESEARCH.md; you rarely need them. Change claims only through a proposal (persona.py proposal / apply).",
        f"> {n} claims ({st['confirmed']} confirmed, {st['signal']} signal, {st['guess']} guess) · updated {m.get('updated', '')}",
        "", "## Story", "", d["story"]["text"] or "(not written yet)", "",
    ]
    q = d["story"]["quote"]
    if q:
        L.append(f"- quote: {q['evidence']} · \"{q['text']}\"")
    L += ["- built from: " + ", ".join(d["story"]["built_from"]), ""]
    act = active(d)
    for sec in CLAIM_SECTIONS:
        L += [f"## {HEADINGS[sec]}", ""]
        cs = [c for c in act if CODES.get(c["code"]) == sec]
        if sec == "job":
            for code, title in JOB_SUBS:
                L += [f"### {title}", ""]
                for c in [c for c in cs if c["code"] == code]:
                    L += fmt_claim(c)
                L.append("")
        else:
            for c in cs:
                L += fmt_claim(c)
            L.append("")
    if d["related"]:
        L += [f"## {HEADINGS['related']}", ""]
        L += [f"- {r['persona']} · {r['title']} · {r['relation']} · {r['path']}" for r in d["related"]] + [""]
    ret = [c for c in d["claims"] if c.get("retired")]
    if ret:
        L += [f"## {HEADINGS['retired']}", "", "> No longer true or replaced. Kept so old citations still resolve. Don't cite as current.", ""]
        for c in sorted(ret, key=lambda c: c["id"]):
            L += fmt_claim(c)
        L.append("")
    write_text(Path(folder) / "PERSONA.md", "\n".join(L).rstrip() + "\n")

    # RESEARCH.md
    L = [f"# {m.get('id')} · {m.get('name')}: research", "",
         "> Everything behind PERSONA.md: the studies, the evidence quotes, the research plan, image prompts and the change log.",
         "> Agents using the persona for design don't need this file. Read it to check a quote, update the persona or plan research.",
         "> Written by persona.py. Change studies and evidence only through a proposal; Plan and Images may be edited, then run build.",
         "", f"## {HEADINGS['studies']}", ""]
    for s in sorted(d["studies"], key=lambda s: study_num(s["id"])):
        L.append(f"- **{s['id']}** · {s['type']} · {s['name']} · {s['when']}")
        for k in ("who", "originals", "note"):
            if s.get(k):
                L.append(f"  - {k}: {s[k]}")
    L += ["", f"## {HEADINGS['evidence']}", ""]
    for e in sorted(d["evidence"], key=lambda e: e["id"]):
        L.append(f"- **{e['id']}** · {e['study']} · {e['source']} · {e['date']} · {e['where'] or '—'}")
        L.append(f"  > {e['quote']}")
        if e.get("note"):
            L.append(f"  - note: {e['note']}")
    r = d["research"]
    L += ["", f"## {HEADINGS['research']}", "", "### Sources", ""]
    L += [f"- {s['type']} · {s['state']}" + (f" · {s['note']}" if s.get("note") else "") for s in r["sources"]]
    L += ["", "### Backlog", ""]
    for b in r["backlog"]:
        L += [f"- **{b['id']}** · {b['priority']} · {b['question']}", "  - settles: " + ", ".join(b["settles"]),
              f"  - method: {b['method']}"]
    L += ["", "### Folders", "", "> Research folders the scan watches, relative to this folder.", ""]
    L += [f"- {f}" for f in r["folders"]]
    L += ["", "### Read", "", "> Research files already read into this persona.", ""]
    L += [f"- {x['path']} · {x['date']}" for x in r["read"]]
    L += ["", f"## {HEADINGS['images']}", "",
          "> Images are for people. Agents: don't open the image files; each prompt says what its image shows.", ""]
    im = d["images"]
    L += [f"- character sheet: {im['character_sheet']}", f"- guardrails: {im['guardrails']}", ""]
    for p in im["prompts"]:
        L.append(f"- **{p['id']}** · {p['kind']} · {p['moment'] or '—'} · {p['image'] or 'none'}")
        L.append(f"  - prompt: {p['prompt']}")
        if p.get("outdated"):
            L.append("  - outdated: yes")
    L += ["", f"## {HEADINGS['log']}", "", "> Accepted changes, newest first. Rejected proposals are not recorded.", ""]
    for entry in d["log"]:
        L += [x for x in entry]
        if entry and entry[-1].strip():
            L.append("")
    write_text(Path(folder) / "RESEARCH.md", "\n".join(L).rstrip() + "\n")


def study_num(i):
    m = re.match(r"^S(\d+)$", i or "")
    return int(m.group(1)) if m else 0


# ---------------------------------------------------------------- check

def check(d, folder=None, quiet=False, check_hash=True):
    errs, warns = list(d.get("_errors", [])), []
    E, W = errs.append, warns.append
    m = d["meta"]
    if m.get("schema") != SCHEMA:
        E(f"schema must be '{SCHEMA}' (got '{m.get('schema', '')}')")
    for k in ("id", "name", "title", "product", "segment", "decision", "access", "created", "updated"):
        if not m.get(k):
            E(f"frontmatter '{k}' is missing")
    pid = m.get("id", "")
    if pid and not re.match(r"^P\d+$", pid):
        E(f"id '{pid}' must look like P1, P2…")
    for k in ("created", "updated"):
        if m.get(k) and not DATE_RE.match(m[k]):
            E(f"{k} '{m[k]}' is not YYYY-MM-DD")
    if check_hash and m.get("hash") and m["hash"] != content_hash(d):
        E("claims, their order or evidence were edited by hand (hash mismatch). Undo the edit and use a proposal, "
          "or record it with: build --summary \"why\" --author NAME")

    em, cm = emap(d), cmap(d)
    seen = {}
    for c in d["claims"]:
        seen[c["id"]] = seen.get(c["id"], 0) + 1
    for k, n in seen.items():
        if n > 1:
            E(f"duplicate claim id {k} (x{n})")
    used_ev = set()
    for c in d["claims"]:
        i = c["id"]
        idm = ID_RE.match(i)
        if not idm:
            E(f"{i}: id must be <persona>-<CODE>-NN (line {c['_line']})")
            continue
        if idm.group(1) != pid:
            E(f"{i}: prefix must be the persona id {pid}")
        if c["code"] not in CODES:
            E(f"{i}: code {c['code']} not in {', '.join(CODES)}")
            continue
        want = "retired" if c.get("retired") else CODES[c["code"]]
        if c["_heading"] != want:
            E(f"{i}: belongs under '## {HEADINGS[want]}', found under '## {HEADINGS[c['_heading']]}'")
        if not c["statement"].strip():
            E(f"{i}: empty statement")
        for x in c["for"] + c["against"]:
            used_ev.add(x)
            if x not in em:
                E(f"{i}: evidence {x} does not exist")
        both = set(c["for"]) & set(c["against"])
        if both:
            E(f"{i}: {', '.join(sorted(both))} both for and against")
        if c.get("retired"):
            continue
        sup, con = ev_of(d, c)
        rule = rule_status(sup, con)
        o = c.get("override")
        if o and (o.get("status") not in STATUSES or not o.get("reason")):
            E(f"{i}: override needs a status ({', '.join(STATUSES)}) and a reason")
        elif o and not sup and o["status"] != "guess":
            E(f"{i}: nothing supports this claim, so an override can't make it '{o['status']}'")
        if rule == "guess" and not c["basis"].strip():
            E(f"{i}: guess without basis (say where the guess comes from)")
        if c["code"] == "MOM":
            if not c["title"] or not c["scene"]:
                E(f"{i}: pain moments need title and scene")
            if not c["pains"]:
                W(f"{i}: not linked to any pains (- pains:)")
            for t in c["pains"]:
                if t not in cm or cm[t]["code"] != "PAIN":
                    E(f"{i}: pains -> {t} is not a PAIN claim")
                elif cm[t].get("retired"):
                    W(f"{i}: pains -> {t} is retired")
        elif c["pains"] or c["title"] or c["scene"]:
            E(f"{i}: title, scene and pains are only for pain moments")
        if c["term"] and c["code"] != "BEH":
            W(f"{i}: term is meant for behaviours (the user's own words)")
    for c in active(d):
        if c.get("status") is None:
            continue
        sup, con = ev_of(d, c)
        exp = c["override"]["status"] if c.get("override") and c["override"].get("status") in STATUSES else rule_status(sup, con)
        if c["status"] != exp:
            E(f"{c['id']}: status '{c['status']}' but the rule gives '{exp}' (run build)")

    act = active(d)
    jobs = [c for c in act if c["code"] == "JOB"]
    if len(jobs) != 1:
        E(f"exactly one main job (JOB) needed, found {len(jobs)}")
    nm = sum(1 for c in act if c["code"] == "MOM")
    if not 2 <= nm <= 4:
        W(f"{nm} pain moments; aim for 2–4")
    for code in ("OUT", "FEEL", "PAIN", "BEH", "CTX"):
        if not any(c["code"] == code for c in act):
            W(f"no {code} claims yet (gap)")

    sids = {}
    for s in d["studies"]:
        sids[s["id"]] = sids.get(s["id"], 0) + 1
        if not re.match(r"^S\d+$", s["id"]):
            E(f"{s['id']}: study id must be S1, S2…")
        if s["type"] not in EV_TYPES:
            E(f"{s['id']}: type '{s['type']}' not in {', '.join(sorted(EV_TYPES))}")
        if not s["name"] or not s["when"]:
            E(f"{s['id']}: study needs a name and when it was done")
        if not s.get("originals"):
            W(f"{s['id']}: no 'originals' (where the recordings, transcripts or exports are kept)")
    for k, n in sids.items():
        if n > 1:
            E(f"duplicate study id {k}")
    used_st = set()
    ids = set()
    for e in d["evidence"]:
        i = e["id"]
        if not re.match(r"^EV-\d{4,}$", i):
            E(f"{i}: evidence id must be EV-NNNN")
        if i in ids:
            E(f"duplicate evidence id {i}")
        ids.add(i)
        if e["study"] not in sids:
            E(f"{i}: study '{e['study']}' is not under ## Studies in RESEARCH.md")
        used_st.add(e["study"])
        for k in ("source", "quote", "date"):
            if not e.get(k):
                E(f"{i}: {k} missing")
        if e.get("date") and not DATE_RE.match(e["date"]):
            E(f"{i}: date '{e['date']}' is not YYYY-MM-DD")
        if i not in used_ev:
            W(f"{i}: not used by any claim")
        if not e.get("where"):
            W(f"{i}: no 'where' (timestamp, page or row in the original)")
    for s in sids:
        if s not in used_st:
            W(f"{s}: study has no evidence")

    for t in d["story"]["built_from"]:
        if t not in cm:
            E(f"story built from {t}, which does not exist")
    if not d["story"]["text"]:
        W("story not written yet")
    q = d["story"]["quote"]
    if q:
        e = em.get(q["evidence"])
        if not e:
            E(f"story quote evidence {q['evidence'] or '(none)'} does not exist")
        elif norm(q["text"]) not in norm(e["quote"]):
            W(f"story quote is not verbatim from {e['id']}")

    im = d["images"]
    pids, have = set(), set()
    for p in im["prompts"]:
        i = p["id"]
        if i in pids:
            E(f"duplicate image id {i}")
        pids.add(i)
        if p["kind"] not in IMG_KINDS:
            E(f"{i}: kind must be portrait, scene or pov")
        if p["moment"] and (p["moment"] not in cm or cm[p["moment"]]["code"] != "MOM"):
            E(f"{i}: {p['moment']} is not a pain moment")
        if p["kind"] in ("scene", "pov") and not p["moment"]:
            E(f"{i}: scene and pov images need a moment")
        if not p["prompt"]:
            E(f"{i}: empty prompt")
        img = p["image"]
        if img:
            if re.match(r"^(data|https?):", img):
                E(f"{i}: images must be files in img/ (no data: URIs or URLs), so agents never load them by accident")
            elif not img.startswith("img/") or ".." in img:
                E(f"{i}: image path must be a file in img/")
            elif folder and not (Path(folder) / img).exists():
                W(f"{i}: image file not found: {img}")
        have.add((p["kind"], p["moment"]))
    if not im["character_sheet"]:
        W("images: character sheet missing (keeps the person consistent across images)")
    if ("portrait", "") not in have:
        W("no portrait prompt (IMG-PORTRAIT)")
    for c in act:
        if c["code"] == "MOM":
            for k in ("scene", "pov"):
                if (k, c["id"]) not in have:
                    W(f"{c['id']}: no {k} image prompt")

    r = d["research"]
    for s in r["sources"]:
        if s["state"] not in SRC_STATES:
            E(f"research source '{s['type']}': state must be {', '.join(sorted(SRC_STATES))}")
    for b in r["backlog"]:
        if b["priority"] not in PRIORITIES:
            E(f"{b['id']}: priority must be high, medium or low")
        for t in b["settles"]:
            if t not in cm:
                E(f"{b['id']}: settles unknown claim {t}")
    if folder:
        for f in r["folders"]:
            if not under(folder, f).exists():
                W(f"research folder not found: {f}")
        for x in d["related"]:
            if re.match(r"^\s*[a-zA-Z][\w+.-]*:", x["path"] or ""):
                E(f"related persona {x['persona']}: use a relative path, not '{x['path']}'")
            elif x["path"] and not under(folder, x["path"]).exists():
                W(f"related persona {x['persona']}: {x['path']} not found")
        if (Path(folder) / "persona.html").exists() and "data:image" in read_text(Path(folder) / "persona.html"):
            E("persona.html contains embedded image data; rebuild it (images must stay in img/)")
        qw, checked, found = quote_warnings(d, folder)
        warns += qw
        if not quiet and d["evidence"]:
            print(f"quotes: {found} of {checked} found word for word in the research files" if checked
                  else "quotes: not checked, no readable research files under Plan > Read")

    if not quiet:
        for x in errs:
            print("ERROR", x)
        for x in warns:
            print("WARN ", x)
        st, n = counts(d)
        print(f"{len(errs)} errors, {len(warns)} warnings · {n} claims ({st['confirmed']} confirmed, {st['signal']} signal, "
              f"{st['guess']} guess) · {len(d['evidence'])} evidence")
    return errs, warns


# ---------------------------------------------------------------- change log (in RESEARCH.md)


def log_line(x):
    op, c = x["op"], x.get("claim", "")
    ev = (" + " + ", ".join(x["evidence"])) if x.get("evidence") else ""
    why = f": {x['rationale']}" if x.get("rationale") else ""
    if op == "status":
        return f"- **status** {c}: {x['from']} → {x['to']}"
    if op == "modify":
        f = "; ".join(f"{k} \"{v['from']}\" → \"{v['to']}\"" for k, v in x["fields"].items())
        return f"- **modify** {c}{ev} {f}{why}"
    if op == "move":
        return f"- **move** {c} before {x['before']}{why}"
    if op == "override":
        return f"- **override** {c} → {x.get('status') or 'rule'}{why}"
    if op == "create":
        return f"- **create** {x['claims']} claims, {x['evidence_items']} evidence items"
    if op == "manual":
        return f"- **manual edit** of claims or evidence{why}"
    return f"- **{op}** {c}{ev}{why}"


def log_count(d):
    nums = [int(m.group(1)) for e in d["log"] for m in [re.match(r"^### #(\d+)", e[0])] if m]
    return max(nums or [0])


def append_log(d, date, batch, author, summary, changes):
    """Add an entry at the top of the change log (in memory; written to RESEARCH.md by finish)."""
    n = log_count(d) + 1
    entry = [f"### #{n} · {date} · {batch}", "", f"By {author}. {summary}", ""] + [log_line(x) for x in changes] + [""]
    d["log"].insert(0, entry)
    return n


def last_log(d):
    for e in d["log"]:
        m = re.match(r"^### #(\d+) · (\S+) · (.+)$", e[0])
        text = next((x for x in e[1:] if x.startswith("By ")), "")
        if m:
            t = re.match(r"^By .+?\. (.+)$", text)
            return {"n": m.group(1), "date": m.group(2), "batch": m.group(3), "text": t.group(1) if t else text}
    return None


# ---------------------------------------------------------------- HTML
# persona.html is two screens: 1) the persona, 2) the two moments that hurt most.
# Each statement carries a two-state icon; clicking it opens the evidence side panel (no hover tooltips).
# Empty image slots show a card to copy the image prompt.

# Context (CTX) shows only when there is no story: the story already restates it.
SHOW = {"CTX": 3, "OUT": 3, "FEEL": 3, "PAIN": 4, "BEH": 3, "MOM": 2}


def esc(s):
    return html.escape(str(s or ""), quote=True)


def short(s, n=64):
    return s if len(s) <= n else s[:n].rsplit(" ", 1)[0] + "…"


ICON_EV = ('<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7.2" fill="currentColor"/>'
           '<path d="M4.7 8.2l2.2 2.2 4.4-4.6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>')
ARROW = '<svg class="arr" viewBox="0 0 40 12" aria-hidden="true"><path d="M0 6h39M32 1l7 5-7 5"/></svg>'
MARK = ('<svg class="mark" viewBox="0 0 200 200" aria-hidden="true"><path d="M25,158 C110,158 90,42 175,42"/>'
        '<circle cx="100" cy="100" r="23.4"/></svg>')
SIGN = ('<div class="sign"><span class="prod">Persona+</span>'
        f'<a class="site" href="https://adamwaliszewski.com">{MARK}<span>adamwaliszewski.com</span></a></div>')
ICON_GUESS = ('<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.4" '
              'stroke-dasharray="2.6 2"/><text x="8" y="11.3" text-anchor="middle" font-size="8.5" font-weight="700" fill="currentColor" '
              'font-family="system-ui,Segoe UI,Arial">?</text></svg>')


def plural(n, word):
    return f'{n} {word}{"" if n == 1 else "s"}'


def ev_item(d, e):
    smap = {s["id"]: s for s in d["studies"]}
    s = smap.get(e["study"], {})
    trace = " · ".join(x for x in (esc(e["source"]), esc(fmt_date(e["date"])), esc(e["where"]) if e["where"] else "") if x)
    study = f'{esc(e["study"])} · {esc(s.get("type", ""))} · {esc(s.get("name", ""))}' if s else esc(e["study"])
    note = f'<span class="note">{esc(e["note"])}</span>' if e.get("note") else ""
    return (f'<li><q>{esc(e["quote"])}</q><span class="trace">{trace}</span>'
            f'<span class="study">{study}</span>{note}<i>{esc(e["id"])}</i></li>')


def drawer_html(d, c):
    """Everything behind one statement, for the side panel: status, basis, every quote with its trace."""
    sup, con = ev_of(d, c)
    title = c.get("title") or c["statement"]
    if c["status"] == "guess":
        status = f'Guess · nothing supports it yet, {plural(len(sources(con)), "source")} against' if con else "Guess · not verified yet"
    else:
        status = (f'{"Confirmed" if c["status"] == "confirmed" else "Signal"} · {plural(len(sources(sup)), "source")}'
                  f'{f" for, {len(sources(con))} against" if con else ""} · latest evidence {esc(fmt_date(c["verified"]))}')
    out = [f'<p class="dk">{esc(c["id"])}</p><h4>{esc(title)}</h4>']
    if c.get("title"):
        out.append(f'<p class="dst">{esc(c["statement"])}</p>')
    out.append(f'<p class="dstat {"guess" if c["status"] == "guess" else "ev"}">{status}</p>')
    if c.get("override"):
        o = c["override"]
        out.append(f'<p class="dnote">Status set to {esc(o["status"])} by {esc(o["by"])}: {esc(o["reason"])}</p>')
    if c.get("basis"):
        out.append(f'<h5>{"Based on" if c["status"] == "guess" else "Also based on"}</h5><p class="dnote">{esc(c["basis"])}</p>')
    if sup:
        out.append(f'<h5>Supporting evidence · {plural(len(sup), "quote")}</h5><ol class="evl">'
                   + "".join(ev_item(d, e) for e in sup) + "</ol>")
    if con:
        out.append(f'<h5 class="con">Contradicting evidence · {plural(len(con), "quote")}</h5><ol class="evl con">'
                   + "".join(ev_item(d, e) for e in con) + "</ol>")
    out.append('<p class="dfoot">Studies and full quotes: RESEARCH.md</p>')
    return f'<template id="ev-{esc(c["id"])}">{"".join(out)}</template>'


def mark(d, c):
    kind = "guess" if c["status"] == "guess" else "ev"
    label = "Guess, not verified yet" if kind == "guess" else "Backed by research"
    return (f'<span class="v {kind}" tabindex="0" role="button" data-ev="{esc(c["id"])}" '
            f'aria-label="{label}. Show evidence for {esc(c["id"])}">{ICON_GUESS if kind == "guess" else ICON_EV}</span>')


def say_html(target, cls=""):
    """'In their words' chip: opens the side panel with the quotes (template ev-<target>)."""
    return (f'<span class="say{" " + cls if cls else ""}" tabindex="0" role="button" data-ev="{esc(target)}">'
            f'<span class="qm">“</span> In their words</span>')


def story_drawer(d, q, qe):
    name = d["meta"].get("name", "")
    return (f'<template id="ev-story"><p class="dk">In their words</p><h4>The quote behind {esc(name)}</h4>'
            f'<ol class="evl">{ev_item(d, dict(qe, quote=q["text"]))}</ol>'
            '<p class="dfoot">Studies and full quotes: RESEARCH.md</p></template>')


def claim_li(d, c):
    term = f'<b class="term">“{esc(c["term"])}”</b> ' if c.get("term") else ""
    return f'<li>{mark(d, c)}<span>{term}{esc(c["statement"])}</span></li>'


def claims_ul(d, cs, cls="", empty="Nothing here yet."):
    if not cs:
        return f'<p class="none">{esc(empty)}</p>'
    return f'<ul class="cl{" " + cls if cls else ""}">' + "".join(claim_li(d, c) for c in cs) + "</ul>"


def rank(d, cs):
    """Page order = the order of the lines in PERSONA.md, most important first. People decide it (`move` in a
    proposal); evidence never does. The icon shows how well each statement is backed."""
    place = {c["id"]: i for i, c in enumerate(d["claims"])}
    return sorted(cs, key=lambda c: place[c["id"]])


def on_page(d):
    """{code: [IDs of the claims persona.html shows]}; context shows only while there is no story."""
    return {k: [c["id"] for c in rank(d, active(d)) if c["code"] == k][:n]
            for k, n in SHOW.items() if not (k == "CTX" and d["story"]["text"])}


def page_changes(before, after, added=()):
    """Lines that say which claims enter and leave the page, and which new ones don't reach it."""
    a, b = on_page(before), on_page(after)
    cm = {**cmap(before), **cmap(after)}
    out = []
    for k in b:
        for word, ids in (("on", [i for i in b[k] if i not in a.get(k, [])]), ("off", [i for i in a.get(k, []) if i not in b[k]])):
            out += [f"{word:<4}{i}  {short(cm[i]['title'] or cm[i]['statement'], 90)}" for i in ids]
        out += [f"not shown  {i}  {short(cm[i]['title'] or cm[i]['statement'], 90)}" for i in added
                if cm[i]["code"] == k and i not in b[k]]
    return out


IMG_EXT = (".png", ".jpg", ".jpeg", ".webp")
ICON_COPY = ('<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.2" y="5.2" width="8.3" height="8.3" rx="1.8" fill="none" '
             'stroke="currentColor" stroke-width="1.5"/><path d="M10.8 3.2V3a1 1 0 0 0-1-1H3.5a1 1 0 0 0-1 1v6.3a1 1 0 0 0 1 1h.2" '
             'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>')
KIND_LABEL = {"portrait": "Portrait", "scene": "Scene", "pov": "Point of view"}


def img_file(folder, p):
    """The prompt's image: the path recorded in RESEARCH.md, else img/<id>.png (or .jpg/.webp) if someone saved it there."""
    if p["image"] and (Path(folder) / p["image"]).exists():
        return p["image"]
    for ext in IMG_EXT:
        rel = f"img/{p['id'].lower()}{ext}"
        if (Path(folder) / rel).exists():
            return rel
    return ""


def find_prompt(d, kind, moment):
    return next((x for x in d["images"]["prompts"] if x["kind"] == kind and (x["moment"] or "") == (moment or "")), None)


def prompt_text(d, p):
    im = d["images"]
    return "\n\n".join(x for x in (im["character_sheet"], p["prompt"], im["guardrails"]) if x)


def prompt_drawer(d, p, what):
    return (f'<template id="ev-img-{esc(p["id"])}"><p class="dk">{esc(p["id"])} · {esc(KIND_LABEL.get(p["kind"], p["kind"]))} image prompt</p>'
            f'<h4>{esc(what)}</h4>'
            f'<p class="dnote">Paste it into any image generator. Save the image as <code>img/{esc(p["id"].lower())}.png</code> '
            f'in this persona\'s folder and rebuild the page; it appears here.</p>'
            f'<div class="ptxt">{esc(prompt_text(d, p))}</div>'
            f'<button class="copy" type="button" data-copy="{esc(p["id"])}">{ICON_COPY}<span class="lbl">Copy prompt</span></button></template>')


def gen_card(ps, title="No image yet"):
    """Quiet note in an empty image slot: copy the prompt to paste into an image generator."""
    rows = "".join(
        f'<span class="gen-b"><button class="copy" type="button" data-copy="{esc(p["id"])}">{ICON_COPY}'
        f'<span class="lbl">Copy {"" if len(ps) == 1 else KIND_LABEL.get(p["kind"], p["kind"]).lower() + " "}prompt</span></button>'
        f'<button class="see" type="button" data-ev="img-{esc(p["id"])}">view</button></span>' for p in ps)
    return f'<div class="gen"><span class="gen-t">{esc(title)}</span>{rows}</div>'


def img_html(folder, d, kind, moment, label, cls="", placeholder=True, extra=()):
    p = find_prompt(d, kind, moment)
    f = img_file(folder, p) if p else ""
    if f:
        out = ""
        if p.get("outdated"):
            out = (f'<span class="badge-out">Outdated · <button class="copy mini" type="button" data-copy="{esc(p["id"])}">'
                   f'<span class="lbl">copy prompt</span></button></span>')
        return (f'<div class="img {cls}"><img src="{esc(f)}" alt="{esc(label)} (AI-generated)" loading="lazy" data-zoom tabindex="0" role="button" aria-label="Enlarge: {esc(label)}">'
                f'<span class="ai" title="AI-generated image of a composite persona, not a real person">AI-generated</span>{out}</div>')
    if not placeholder:
        return ""
    initial = f'<span class="initial">{esc(d["meta"].get("name", "?")[:1])}</span>' if kind == "portrait" else ""
    ps = ([p] if p else []) + [x for x in extra if x]
    if not ps:
        return f'<div class="img empty {cls}">{initial}<span class="ph">{esc(label)} not made yet · no prompt yet</span></div>'
    return f'<div class="img empty {cls}">{initial}{gen_card(ps)}</div>'


def render_html(folder, d):
    m = d["meta"]
    name = m.get("name", "")
    act = active(d)
    by = lambda code: rank(d, [c for c in act if c["code"] == code])
    pick = lambda code: by(code)[:SHOW[code]]
    cm, em = cmap(d), emap(d)
    st, n = counts(d)
    q = d["story"]["quote"]
    qe = em.get(q["evidence"]) if q else None
    job = by("JOB")
    moms = pick("MOM")
    last = last_log(d)
    legend = (f'<p class="legend"><span class="v ev">{ICON_EV}</span> backed by research '
              f'<span class="v guess">{ICON_GUESS}</span> guess<span class="hint"> · click an icon for the evidence</span></p>')
    more = {0: "", 1: "The moment that hurts most"}.get(len(moms), f"The {['', '', 'two', 'three', 'four'][len(moms)]} moments that hurt most")
    story = d["story"]["text"]
    if story:
        story_block = f'<p class="story">{esc(story)}</p>' + (say_html("story") if qe else "")
    elif q:
        story_block = f'<blockquote>“{esc(q["text"])}”<cite>{esc(qe["source"]) if qe else ""}</cite></blockquote>'
    else:
        story_block = ""

    s1 = f'''<section class="screen s1" id="persona">
  <div class="left">
    <div class="idhead{" long" if max([len(w) for w in name.split()] or [0]) > 7 else ""}">
      {img_html(folder, d, "portrait", "", f"{name}, portrait", "portrait")}
      <div><p class="eyebrow">Persona {esc(m.get("id"))} · {esc(m.get("product"))}</p>
      <h1 style="--n: {max([len(w) for w in name.split()] or [4])}">{esc(name)}</h1>
      <p class="role">{esc(m.get("title"))}</p></div>
    </div>
    <i class="sep" aria-hidden="true"></i>
    {story_block}
    {"" if story else claims_ul(d, pick("CTX"), "ctx", "")}
  </div>
  <div class="right">
    <h3>What {esc(name)} is trying to do</h3>
    {claims_ul(d, job[:1], "big dn", "No main job yet.")}
    <div class="quad">
      <div><h3>Where it hurts</h3>{claims_ul(d, pick("PAIN"), "dn")}</div>
      <div><h3>Success looks like</h3>{claims_ul(d, pick("OUT"), "dn")}</div>
      <div><h3>How {esc(name)} wants to feel</h3>{claims_ul(d, pick("FEEL"))}</div>
      <div><h3>How {esc(name)} does it today</h3>{claims_ul(d, pick("BEH"))}</div>
    </div>
    <div class="foot">{legend}{f'<a class="more" href="#moments"><span>{more}</span>{ARROW}</a>' if more else ""}</div>
  </div>
  {SIGN}
</section>'''

    arts = []
    for i, c in enumerate(moms):
        ps = [cm[p] for p in c["pains"] if p in cm and not cm[p].get("retired")]
        sup = ev_of(d, c)[0]
        pov = img_html(folder, d, "pov", c["id"], f"{c['title']}: what {name} sees", "pov", placeholder=False)
        pp = find_prompt(d, "pov", c["id"])
        extra = [pp] if pp and not pov else []
        arts.append(f'''<article class="moment">
    <div class="pics">{img_html(folder, d, "scene", c["id"], f"{c['title']}: the scene", "scene", extra=extra)}{pov}</div>
    <p class="eyebrow">Moment {i + 1}</p>
    <h2>{mark(d, c)}<span>{esc(c["title"])}</span></h2>
    <p class="scene-txt">{esc(c["scene"])}</p>
    {say_html(c["id"]) if sup else ""}
    <h3>What hurts here</h3>{claims_ul(d, rank(d, ps), "", "No linked pains yet.")}
  </article>''')
    s2 = f'''<section class="screen s2" id="moments">
  <header class="head"><p class="eyebrow">Persona {esc(m.get("id"))} · {esc(name)}, {esc(m.get("title", "").lower())}</p>
  <h2>The moments that hurt most</h2><a class="back" href="#persona">{ARROW}<span>{esc(name)}</span></a></header>
  <div class="moms">{"".join(arts) or '<p class="none">No pain moments yet.</p>'}</div>
  {SIGN}
</section>'''

    rel = ""
    if d["related"]:
        items = []
        for r in d["related"]:
            label = f'{esc(r["persona"])} · {esc(r["title"])}'
            if r["path"]:
                label = f'<a href="{esc(r["path"].replace("PERSONA.md", "persona.html"))}">{label}</a>'
            items.append(f'{label} ({esc(r["relation"])})')
        rel = f'<p>Related personas: {", ".join(items)}</p>'
    shown = len(job[:1]) + sum(len(pick(k)) for k in SHOW if not (k == "CTX" and story))
    foot = f'''<footer class="pagefoot">
  <p class="access">🔒 {esc(m.get("access"))}</p>
  <p>Showing the first {shown} of {n} statements, in PERSONA.md order (most important first); all of them are in <a href="PERSONA.md">PERSONA.md</a>.
  Studies, evidence and the change log: <a href="RESEARCH.md">RESEARCH.md</a>. Images are synthetic.</p>
  <p>Updated {esc(fmt_date(m.get("updated")))}{f' · last change #{esc(last["n"])} ({esc(fmt_date(last["date"]))}): {esc(last["text"])}' if last else ""}</p>
  {rel}
</footer>'''
    drawers = "".join(drawer_html(d, c) for c in act)
    if story and qe:
        drawers += story_drawer(d, q, qe)
    titles = {c["id"]: c.get("title") or c["id"] for c in act if c["code"] == "MOM"}
    for p in d["images"]["prompts"]:
        what = f"{name}, portrait" if p["kind"] == "portrait" else f'{titles.get(p["moment"], p["moment"])} · {KIND_LABEL.get(p["kind"], p["kind"]).lower()}'
        drawers += prompt_drawer(d, p, what)
    page = f'<i class="xa" id="x-persona"></i><i class="xa" id="x-moments"></i>\n{s1}\n{s2}\n{foot}\n<div hidden>{drawers}</div>'
    tpl = read_text(HTML_TEMPLATE)
    title = f"{name} · {m.get('title', '')} · Persona"
    out = tpl.replace("{{TITLE}}", esc(title)).replace("<!--PAGE-->", page)
    write_text(Path(folder) / "persona.html", out)


# ---------------------------------------------------------------- commands

def finish(folder, d, quiet=False):
    """Write PERSONA.md (with hash), RESEARCH.md and persona.html."""
    for p in d["images"]["prompts"]:
        if not p["image"]:
            f = img_file(folder, p)
            if f:
                p["image"] = f
                if not quiet:
                    print(f"found {f} for {p['id']}; recorded it in RESEARCH.md")
    d["meta"]["hash"] = content_hash(d)
    files = [Path(folder) / "PERSONA.md", Path(folder) / "RESEARCH.md"]
    old = [read_text(f) for f in files]
    write_md(folder, d)
    back = load(folder)  # read our own output: it must say the same thing, or nothing changes
    if back["_errors"] or content_hash(back) != d["meta"]["hash"]:
        for f, s in zip(files, old):
            write_text(f, s)
        die("not written: some text would break the file format. " + "; ".join(back["_errors"][:3]), 1)
    render_html(folder, d)
    if not quiet:
        print(f"wrote PERSONA.md, RESEARCH.md and persona.html in {folder}")


def cmd_new(folder, author, batch, force):
    folder = Path(folder)
    for f in ("PERSONA.md", "RESEARCH.md"):
        if not (folder / f).exists():
            die(f"draft {folder / f} first (format: references/file-format.md)")
    d = load(folder)
    if d["log"] and not force:
        die("RESEARCH.md already has a change log: this persona exists. Use update (proposal + apply), or --force to start over")
    d["log"] = []
    m = d["meta"]
    m["schema"] = SCHEMA
    if not m.get("created"):
        m["created"] = today()
    m["updated"] = m.get("updated") or m["created"]
    m["access"] = m.get("access") or DEFAULT_ACCESS
    m["hash"] = ""
    sync(d)
    errs, _ = check(d, folder, check_hash=False)
    if errs:
        die("not created: fix the errors above", 1)
    (folder / "img").mkdir(exist_ok=True)
    append_log(d, m["created"], batch or "initial synthesis", author or "agent",
               f"Persona created with {len(d['claims'])} claims and {len(d['evidence'])} evidence items "
               f"from {len(d['studies'])} stud{'y' if len(d['studies']) == 1 else 'ies'}.",
               [{"op": "create", "claims": len(d["claims"]), "evidence_items": len(d["evidence"])}])
    if not (folder / "AGENTS.md").exists() or force:
        write_text(folder / "AGENTS.md", read_text(AGENTS_TEMPLATE).replace("{{ID}}", m["id"]).replace("{{NAME}}", m["name"]))
    finish(folder, d)


def cmd_build(folder, summary, author):
    d = load(folder)
    manual = bool(d["meta"].get("hash")) and d["meta"]["hash"] != content_hash(d)
    if manual and not summary:
        check(d, folder)
        die("not built", 1)
    changes = sync(d)
    errs, _ = check(d, folder, check_hash=False)
    if errs:
        die("not built: fix the errors above", 1)
    if manual:
        d["meta"]["updated"] = today()
        log = [{"op": "manual", "rationale": summary}] + [{"op": "status", "claim": c, "from": a, "to": b} for c, a, b in changes]
        n = append_log(d, today(), "manual edit", author or "agent", summary, log)
        print(f"recorded manual edit as change #{n}")
    finish(folder, d)


def load_proposal(path, d):
    try:
        pr = json.loads(read_text(path))
    except (OSError, ValueError) as e:
        die(f"cannot read proposal: {e}")
    pr = one_line(pr)
    lists = [pr.get(k, []) for k in ("changes", "evidence", "studies")] if isinstance(pr, dict) else [None]
    if not all(isinstance(x, list) and all(isinstance(y, dict) for y in x) for x in lists):
        die("proposal must be an object with lists of changes, evidence and studies (references/file-format.md)")
    for x in lists[1] + lists[2]:
        if not isinstance(x.get("id"), str) or not all(isinstance(v, str) for v in x.values()):
            die(f"every evidence item and study needs an id and text fields: {json.dumps(x, ensure_ascii=False)[:120]}")
    for ch in lists[0]:
        c = ch.get("claim")
        if ch.get("op") == "add" and not (isinstance(c, dict) and isinstance(c.get("id"), str) and isinstance(c.get("statement"), str)):
            die(f"{ch.get('cid')}: add needs a claim with id and statement")
        if ch.get("op") != "add" and not isinstance(c, str):
            die(f"{ch.get('cid')}: claim must be an ID")
    if pr.get("schema") != PROPOSAL_SCHEMA:
        die(f"proposal schema must be '{PROPOSAL_SCHEMA}'")
    if pr.get("persona") != d["meta"].get("id"):
        die(f"proposal is for {pr.get('persona')}, persona is {d['meta'].get('id')}")
    for k in ("date", "author", "batch", "summary"):
        if not pr.get(k):
            die(f"proposal.{k} missing")
    cids = [ch.get("cid") for ch in pr.get("changes", [])]
    if not cids or len(cids) != len(set(cids)) or not all(cids):
        die("every change needs a unique cid")
    return pr


def run_changes(d, pr, accept):
    log = []
    cm = cmap(d)
    have = emap(d)
    hs = {s["id"] for s in d["studies"]}
    new_st = {}
    for s in pr.get("studies", []):
        if s.get("id") in hs:
            raise ValueError(f"study {s.get('id')} already exists; reuse it or use a new id (next-id S)")
        new_st[s["id"]] = {k: s.get(k, "") for k in ("id", "type", "name", "when", "who", "originals", "note")}
    new = {}
    for e in pr.get("evidence", []):
        if e["id"] in have:
            raise ValueError(f"evidence {e['id']} already exists in the persona; use a new id (next-id EV)")
        x = {k: e.get(k, "") for k in ("id", "study", "source", "date", "where", "quote", "note")}
        if x["study"] not in hs and x["study"] not in new_st:
            raise ValueError(f"evidence {x['id']}: study '{x['study']}' is not in the persona or the proposal")
        new[x["id"]] = x
    used = set()

    def take(ids):
        for i in ids or []:
            if i in new:
                used.add(i)
            elif i not in have:
                raise ValueError(f"evidence {i} is not in the proposal or the persona")
        return list(ids or [])

    for ch in pr["changes"]:
        if ch["cid"] not in accept:
            continue
        op, why = ch.get("op"), ch.get("rationale", "")
        if op == "add":
            c = ch.get("claim") or {}
            cid = c.get("id", "")
            if cid in cm:
                raise ValueError(f"{ch['cid']}: {cid} already exists (ids are never reused)")
            idm = ID_RE.match(cid)
            if not idm or idm.group(2) not in CODES:
                raise ValueError(f"{ch['cid']}: bad claim id '{cid}'")
            nc = {"id": cid, "code": idm.group(2), "_heading": CODES[idm.group(2)], "_line": 0, "status": None,
                  "verified": None, "statement": c.get("statement", ""), "for": take(ch.get("evidence")), "against": [],
                  "basis": c.get("basis", ""), "term": c.get("term", ""), "title": c.get("title", ""),
                  "scene": c.get("scene", ""), "pains": list(c.get("pains") or []), "override": None, "retired": None}
            d["claims"].append(nc)
            cm[cid] = nc
            log.append({"op": "add", "claim": cid, "evidence": nc["for"], "rationale": why})
            continue
        cid = ch.get("claim")
        if cid not in cm:
            raise ValueError(f"{ch['cid']}: claim {cid} not found")
        c = cm[cid]
        if op in ("support", "contradict"):
            ids = take(ch.get("evidence"))
            if not ids:
                raise ValueError(f"{ch['cid']}: {op} needs evidence")
            key = "for" if op == "support" else "against"
            if all(i in c[key] for i in ids):
                raise ValueError(f"{ch['cid']}: {', '.join(ids)} already linked to {cid}")
            c[key] += [i for i in ids if i not in c[key]]
            log.append({"op": op, "claim": cid, "evidence": ids, "rationale": why})
        elif op == "modify":
            fields = {}
            for k, v in (ch.get("set") or {}).items():
                if k not in MODIFIABLE:
                    raise ValueError(f"{ch['cid']}: '{k}' can't be modified (retire and add instead)")
                fields[k] = {"from": c.get(k), "to": v}
                c[k] = list(v) if k == "pains" else v
            if not fields:
                raise ValueError(f"{ch['cid']}: modify without 'set'")
            ids = take(ch.get("evidence"))
            c["for"] += [i for i in ids if i not in c["for"]]
            log.append({"op": "modify", "claim": cid, "fields": fields, "evidence": ids, "rationale": why})
        elif op == "retire":
            c["retired"] = {"date": pr["date"], "reason": why or "retired"}
            c["_heading"] = "retired"
            log.append({"op": "retire", "claim": cid, "rationale": why})
        elif op == "move":
            t = cm.get(ch.get("before"))
            if not t or t is c or t["code"] != c["code"] or t.get("retired") or c.get("retired"):
                raise ValueError(f"{ch['cid']}: move needs 'before': another current {c['code']} claim")
            d["claims"].remove(c)
            d["claims"].insert(next(i for i, x in enumerate(d["claims"]) if x is t), c)
            log.append({"op": "move", "claim": cid, "before": t["id"], "rationale": why})
        elif op == "override":
            s = ch.get("status")
            if s is None:
                c["override"] = None
            elif s in STATUSES:
                c["override"] = {"status": s, "reason": why, "by": ch.get("by") or pr["author"], "date": pr["date"]}
            else:
                raise ValueError(f"{ch['cid']}: override status must be {', '.join(STATUSES)} or null")
            log.append({"op": "override", "claim": cid, "status": s, "rationale": why})
        else:
            raise ValueError(f"{ch['cid']}: unknown op '{op}'")
    d["evidence"] += [new[i] for i in sorted(used)]
    needed = {new[i]["study"] for i in used}
    d["studies"] += [new_st[s] for s in sorted(new_st, key=study_num) if s in needed]
    return log


def cmd_proposal(folder, pr_path):
    d = load(folder)
    sync(d)
    pr = load_proposal(pr_path, d)
    sim = copy.deepcopy(d)
    try:
        run_changes(sim, pr, {ch["cid"] for ch in pr["changes"]})
    except ValueError as e:
        die(str(e))
    sync(sim)
    before, after = cmap(d), cmap(sim)
    allev = {**emap(d), **{e["id"]: e for e in pr.get("evidence", [])}}
    print(f"# Proposal for {pr['persona']}: {pr['batch']} ({pr['date']}, by {pr['author']})\n{pr['summary']}\n")
    print(f"{len(pr['changes'])} changes, {len(pr.get('evidence', []))} new evidence items. Status shown = result if all are accepted.\n")
    for ch in pr["changes"]:
        op = ch["op"]
        cid = (ch.get("claim") or {}).get("id") if op == "add" else ch.get("claim")
        b, a = before.get(cid), after.get(cid)
        print(f"{ch['cid']}  {op.upper():<10} {cid}   status: {b['status'] if b else '-'} -> {a['status'] if a else '-'}")
        if op == "add":
            print(f"      + {ch['claim'].get('statement')}")
        elif op == "modify":
            for k, v in (ch.get("set") or {}).items():
                print(f"      {k}: {json.dumps(b.get(k), ensure_ascii=False)}\n   -> {k}: {json.dumps(v, ensure_ascii=False)}")
        elif a:
            print(f"      {a['statement']}")
        if op == "move":
            print(f"      to the place before {ch.get('before')}: {after[ch['before']]['statement']}")
        for i in ch.get("evidence") or []:
            e = allev.get(i)
            if e:
                print(f"      {'-' if op == 'contradict' else '+'} {i} {e['source']}: \"{e['quote']}\"")
        print(f"      why: {ch.get('rationale', '')}\n")
    page = page_changes(d, sim, [ch["claim"]["id"] for ch in pr["changes"] if ch["op"] == "add"])
    print("persona.html if all are accepted:" + ("".join(f"\n  {x}" for x in page) or " shows the same claims") + "\n")
    errs, warns = check(sim, quiet=True, check_hash=False)
    print(f"If all are accepted: {len(errs)} errors, {len(warns)} warnings.")
    for x in errs:
        print("  ERROR", x)
    qw, checked, found = quote_warnings(sim, folder, pr.get("files") or [], {e["id"] for e in pr.get("evidence", [])})
    if checked:
        print(f"New quotes: {found} of {checked} found word for word in the research files.")
    for x in qw:
        print("  WARN ", x)


def cmd_apply(folder, pr_path, accept_arg, approved_by, summary=None):
    d = load(folder)
    errs, _ = check(d, folder, quiet=True)
    if errs:
        check(d, folder)
        die("fix PERSONA.md before applying a proposal", 1)
    sync(d)
    was = copy.deepcopy(d)
    pr = load_proposal(pr_path, d)
    allc = [ch["cid"] for ch in pr["changes"]]
    accept = set(allc) if accept_arg.strip().lower() == "all" else {x.strip() for x in accept_arg.split(",") if x.strip()}
    bad = accept - set(allc)
    if bad:
        die(f"unknown change ids: {', '.join(sorted(bad))}")
    if not accept:
        die("nothing accepted")
    try:
        log = run_changes(d, pr, accept)
    except ValueError as e:
        die(str(e))
    log += [{"op": "status", "claim": c, "from": a, "to": b} for c, a, b in sync(d)]
    cm = cmap(d)
    moved = {x["claim"] for x in log if x["op"] in ("modify", "retire") and cm[x["claim"]]["code"] == "MOM"}
    for p in d["images"]["prompts"]:
        if p["moment"] in moved and p["image"]:
            p["outdated"] = True
    known = {x["path"] for x in d["research"]["read"]}
    for f in pr.get("files") or []:
        if f not in known:
            d["research"]["read"].append({"path": f, "date": pr["date"]})
    d["meta"]["updated"] = pr["date"]
    errs, _ = check(d, folder, quiet=True, check_hash=False)
    if errs:
        for x in errs:
            print("ERROR", x)
        die("not applied: the result would break the contract", 1)
    # the proposal's summary may describe rejected changes, so it is only reused when everything was accepted
    text = summary or (pr["summary"] if len(accept) == len(allc) else f"{plural(len(accept), 'change')} accepted.")
    n = append_log(d, pr["date"], pr["batch"], f"{pr['author']}, approved by {approved_by}", text, log)
    finish(folder, d, quiet=True)
    print(f"applied {len(accept)} of {len(allc)} changes ({len(allc) - len(accept)} rejected, not recorded) -> change #{n} in RESEARCH.md")
    for x in log:
        if x["op"] == "status":
            print(f"  status {x['claim']}: {x['from']} -> {x['to']}")
    for x in page_changes(was, d, [x["claim"] for x in log if x["op"] == "add"]):
        print(f"  page: {x}")
    for c in sorted(moved):
        has = any(p["moment"] == c and p["image"] for p in d["images"]["prompts"])
        print(f"NOTE moment {c} changed: rewrite its image prompts" + ("; its images are marked outdated" if has else ""))
    for x in log:
        if x["op"] == "add" and cm[x["claim"]]["code"] == "MOM":
            print(f"NOTE new moment {x['claim']}: add its IMG-SCENE and IMG-POV prompts")
    for x in quote_warnings(d, folder)[0]:
        print("WARN ", x)


def cmd_review(folder):
    d = load(folder)
    sync(d)
    act = active(d)
    print(f"# Review of {d['meta']['id']} {d['meta']['name']} ({today()})\n")
    g = [c for c in act if c["status"] == "guess"]
    one = [c for c in act if c["status"] == "signal" and not c["against"] and len(sources(ev_of(d, c)[0])) == 1]
    con = [c for c in act if c["against"]]
    print(f"## Guesses: {len(g)}")
    for c in g:
        print(f"  {c['id']}: {c['statement']}  (basis: {c['basis']})")
    print(f"\n## Single source: {len(one)}")
    for c in one:
        print(f"  {c['id']}: {c['statement']}  ({sources(ev_of(d, c)[0])[0]})")
    print(f"\n## Contradictions: {len(con)}")
    for c in con:
        sup, ag = ev_of(d, c)
        print(f"  {c['id']}: {c['statement']}\n      for: {', '.join(sources(sup)) or '-'} | against: {', '.join(sources(ag))}")
        for e in ag:
            print(f"      - {e['id']} {e['source']}: \"{e['quote']}\"")
    print("\n## Coverage (backed = signal or confirmed)")
    for code, label in [("JOB", "Main job"), ("OUT", "Desired outcomes"), ("FEEL", "Feelings"), ("PAIN", "Pains"),
                        ("MOM", "Pain moments"), ("BEH", "Behaviours"), ("CTX", "Context")]:
        cs = [c for c in act if c["code"] == code]
        b = sum(1 for c in cs if c["status"] != "guess")
        print(f"  {label:<18} {len(cs):>2} claims, {b:>2} backed{'  <- gap' if not cs or not b else ''}")
    smap = {s['id']: s for s in d['studies']}
    print(f"\n## Studies: {len(d['studies'])} ({', '.join(sorted({s['type'] for s in d['studies']})) or 'none'})")
    for s in d['studies']:
        print(f"  {s['id']} {s['name']} ({s['when']}): {sum(1 for e in d['evidence'] if e['study'] == s['id'])} evidence items")
    for s in d["research"]["sources"]:
        if s["state"] in ("missing", "partial"):
            print(f"  {s['state']}: {s['type']}" + (f" - {s['note']}" if s.get("note") else ""))
    ps = d["images"]["prompts"]
    filled = [p for p in ps if p["image"]]
    out = [p["id"] for p in ps if p.get("outdated")]
    print(f"\n## Images: {len(filled)}/{len(ps)} made" + (f"; outdated: {', '.join(out)}" if out else ""))
    print(f"\n## Research backlog: {len(d['research']['backlog'])}")
    for b in d["research"]["backlog"]:
        print(f"  {b['id']} [{b['priority']}] {b['question']} -> settles {', '.join(b['settles'])} ({b['method']})")
    new = unread(folder, d)
    print(f"\n## Unread research files: {len(new)}" + ("".join(f"\n  {f}" for f in new[:20])))
    errs, warns = check(d, folder, quiet=True)
    print(f"\n## Contract: {len(errs)} errors, {len(warns)} warnings (run check for details)")


def unread(folder, d):
    folder = Path(os.path.abspath(folder))
    read = {under(folder, x["path"]) for x in d["research"]["read"]}
    out = []
    for f in d["research"]["folders"]:
        base = under(folder, f)
        if not base.exists():
            continue
        for p in sorted(base.rglob("*")):
            parts = p.relative_to(base).parts
            if (p.is_file() and not any(x.startswith(".") or x == "__pycache__" for x in parts)
                    and p.suffix.lower() not in SKIP_EXT and p not in read):
                out.append(os.path.relpath(p, folder).replace(os.sep, "/"))
    return out


def cmd_scan(folder):
    d = load(folder)
    if not d["research"]["folders"]:
        print("no research folders set (RESEARCH.md > Plan > ### Folders)")
        return
    new = unread(folder, d)
    print(f"{len(new)} new file{'s' if len(new) != 1 else ''} in {', '.join(d['research']['folders'])}")
    for f in new:
        print(f"  {f}")


def cmd_next(folder, what):
    d = load(folder)
    w = what.strip().upper()
    if w in ("EV", "EVIDENCE"):
        print(f"EV-{next_num([e['id'] for e in d['evidence']], 'EV-'):04d}")
    elif w == "S":
        print(f"S{max([study_num(s['id']) for s in d['studies']] or [0]) + 1}")
    elif w == "RQ":
        print(f"RQ-{next_num([b['id'] for b in d['research']['backlog']], 'RQ-'):02d}")
    elif w in CODES:
        pref = f"{d['meta']['id']}-{w}-"
        print(f"{pref}{next_num([c['id'] for c in d['claims']], pref):02d}")
    else:
        die(f"unknown code '{what}'; use {', '.join(CODES)}, EV, S or RQ")


def cmd_prompts(folder, which):
    d = load(folder)
    im = d["images"]
    if which and which not in [p["id"] for p in im["prompts"]]:
        die(f"no image prompt {which}")
    for p in im["prompts"]:
        if which and p["id"] != which:
            continue
        print(f"=== {p['id']} ({p['kind']}{', ' + p['moment'] if p['moment'] else ''}) -> save as img/{p['id'].lower()}.png")
        print("\n\n".join(x for x in (im["character_sheet"], p["prompt"], im["guardrails"]) if x) + "\n")


def find_browser(explicit):
    cands = [explicit, os.environ.get("PERSONA_BROWSER")]
    cands += [shutil.which(n) for n in ("google-chrome", "chrome", "chromium", "chromium-browser", "msedge", "microsoft-edge")]
    cands += [r"C:\Program Files\Google\Chrome\Application\chrome.exe", r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
              r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
              "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
              "/Applications/Chromium.app/Contents/MacOS/Chromium"]
    return next((c for c in cands if c and Path(c).exists()), None)


def cmd_png(folder, out_dir, browser):
    b = find_browser(browser)
    if not b:
        die("no Chromium-based browser found; pass --browser PATH or set PERSONA_BROWSER")
    d = load(folder)
    page = (Path(folder) / "persona.html").resolve()
    out = Path(out_dir) if out_dir else Path(folder) / "export"
    out.mkdir(parents=True, exist_ok=True)
    cards = ["persona", "moments"]
    prof = tempfile.mkdtemp(prefix="persona-png-")
    try:
        for k in cards:
            f = (out / f"{d['meta']['id'].lower()}-{k}.png").resolve()
            subprocess.run([b, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", f"--user-data-dir={prof}",
                            "--window-size=1600,900", "--virtual-time-budget=4000", f"--screenshot={f}", page.as_uri() + f"#x-{k}"],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
            print(("wrote " if f.exists() else "FAILED ") + str(f))
    finally:
        shutil.rmtree(prof, ignore_errors=True)


def opt(argv, name):
    if name in argv:
        i = argv.index(name)
        if i + 1 >= len(argv):
            die(f"{name} needs a value")
        v = argv[i + 1]
        del argv[i:i + 2]
        return v
    return None


def main(argv):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except AttributeError:
        pass
    a = list(argv[1:])
    if not a or a[0] == "help" or "-h" in a or "--help" in a:
        print(__doc__)
        return 0
    cmd = a.pop(0)
    flags = {"--author", "--batch", "--force", "--summary", "--accept", "--approved-by", "--out", "--browser"}
    for x in a:
        if x.startswith("--") and x not in flags:
            die(f"unknown option {x} (see --help)")
    a = [one_line(x) if i and a[i - 1] in ("--author", "--batch", "--summary", "--approved-by") else x for i, x in enumerate(a)]
    if cmd == "new":
        author, batch = opt(a, "--author"), opt(a, "--batch")
        force = "--force" in a
        a = [x for x in a if x != "--force"]
        if len(a) != 1:
            die("usage: new <folder>")
        cmd_new(Path(a[0]) if not a[0].lower().endswith(".md") else Path(a[0]).parent, author, batch, force)
        return 0
    if not a:
        print(__doc__)
        return 2
    if cmd == "build":
        summary, author = opt(a, "--summary"), opt(a, "--author")
        cmd_build(folder_of(a[0]), summary, author)
    elif cmd == "check":
        f = folder_of(a[0])
        errs, _ = check(load(f), f)
        return 1 if errs else 0
    elif cmd == "review":
        cmd_review(folder_of(a[0]))
    elif cmd == "proposal":
        if len(a) != 2:
            die("usage: proposal <folder> <proposal.json>")
        cmd_proposal(folder_of(a[0]), a[1])
    elif cmd == "apply":
        acc, by, summary = opt(a, "--accept"), opt(a, "--approved-by"), opt(a, "--summary")
        if len(a) != 2 or not acc or not by:
            die("usage: apply <folder> <proposal.json> --accept all|C1,C2 --approved-by NAME [--summary TEXT]")
        cmd_apply(folder_of(a[0]), a[1], acc, by, summary)
    elif cmd == "scan":
        cmd_scan(folder_of(a[0]))
    elif cmd == "next-id":
        if len(a) != 2:
            die("usage: next-id <folder> <code>")
        cmd_next(folder_of(a[0]), a[1])
    elif cmd == "prompts":
        cmd_prompts(folder_of(a[0]), a[1] if len(a) > 1 else None)
    elif cmd == "png":
        out, br = opt(a, "--out"), opt(a, "--browser")
        cmd_png(folder_of(a[0]), out, br)
    else:
        print(__doc__)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
