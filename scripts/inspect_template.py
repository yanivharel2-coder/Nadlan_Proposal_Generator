#!/usr/bin/env python3
"""Print a template as readable text: which paragraph file holds which sentence.

    python scripts/inspect_template.py                    # general template, everything
    python scripts/inspect_template.py eilat              # the Eilat template
    python scripts/inspect_template.py general tochten    # only sections whose id/name contains "tochten"

Borrowed sections (templates/eilat -> "include") are listed with the template they come from.
"""
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TEMPLATES = ROOT / "templates"
tid = sys.argv[1] if len(sys.argv) > 1 else "general"
needle = sys.argv[2] if len(sys.argv) > 2 else ""

manifest = json.loads((TEMPLATES / tid / "template.json").read_text(encoding="utf-8"))
DOC = TEMPLATES / tid / "document"


def text_of(path: Path) -> str:
    xml = path.read_text(encoding="utf-8")
    return html.unescape("".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", xml)))


def dump(title: str, folder: Path) -> None:
    print(f"\n== {title}  ({folder.relative_to(ROOT)})")
    for p in sorted(folder.glob("*.xml")):
        t = text_of(p).strip()
        print(f"  {p.name}  {t[:110] if t else '(blank line)'}")


if not needle or needle in "header":
    dump("header", DOC / manifest["header"]["dir"])
for s in manifest["sections"]:
    if "include" in s:
        inc = s["include"]
        print(f"\n== {inc['section']} — borrowed from templates/{inc['template']} (edit it there)")
        continue
    if needle in s["id"] or needle in s["name"]:
        info = ""
        if s.get("fields"):
            info += "  fields: " + ", ".join(f["key"] for f in s["fields"])
        if s.get("price"):
            info += f"  price: {s['price']['default']} (in {s['price']['paragraph']})"
        dump(f"{s['id']} — {s['name']}{info}", DOC / s["dir"])
if not needle or needle in "footer":
    dump("footer", DOC / manifest["footer"]["dir"])
