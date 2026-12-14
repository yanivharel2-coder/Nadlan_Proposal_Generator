#!/usr/bin/env python3
"""Build dist/quote-generator.html — one self-contained file.

    python scripts/build.py

Inputs : src/ (html, css, js), templates/<id>/ (Word templates), vendor/jszip.min.js (optional)
Output : dist/quote-generator.html

No third-party Python packages are needed.

A template (templates/<id>/template.json) lists its sections. A section is either
  * native  – its paragraphs live in templates/<id>/document/<dir>/*.xml, or
  * borrowed – {"include": {"template": "general", "section": "x", "numPrMap": {"1/4": "0/2"}}}:
    the paragraphs are taken from another template; bullets are remapped ("level/numId" ->
    "level/numId", numPrMap) and hyperlink relationships are copied into this template's
    word/_rels/document.xml.rels.
"""
import base64
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
TEMPLATES = ROOT / "templates"
DIST = ROOT / "dist"
TEMPLATE_ORDER = ["general", "eilat"]   # order of the tabs in the UI

# Order matters: later files use what earlier ones define.
JS_FILES = [
    "utils.js",
    "state.js",
    "docx/xml.js",
    "docx/patches.js",
    "docx/document.js",
    "docx/package.js",
    "ui/sections.js",
    "ui/chrome.js",
    "ui/actions.js",
    "main.js",
]
CSS_FILES = ["base.css", "components.css", "responsive.css"]
JSZIP_CDN = '<script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>'
RELS_PATH = "word/_rels/document.xml.rels"


def read(path: Path) -> str:
    # newline="" keeps the XML bytes exactly as stored (no CRLF conversion)
    with open(path, encoding="utf-8", newline="") as f:
        return f.read()


def manifest(tid: str) -> dict:
    return json.loads(read(TEMPLATES / tid / "template.json"))


# ---------------------------------------------------------------- package
def load_package(tid: str) -> dict:
    """templates/<id>/package/** -> {zip path: bytes}. [Content_Types].xml goes first."""
    base = TEMPLATES / tid / "package"
    files = [p for p in base.rglob("*") if p.is_file()]
    rel = lambda p: p.relative_to(base).as_posix()
    files.sort(key=lambda p: (rel(p) != "[Content_Types].xml", rel(p)))
    return {rel(p): p.read_bytes() for p in files}


# --------------------------------------------------------------- sections
def load_paragraphs(folder: Path) -> list:
    return [{"file": p.name, "xml": read(p)} for p in sorted(folder.glob("*.xml"))]


def native_section(tid: str, entry: dict) -> dict:
    sec = {k: v for k, v in entry.items() if k != "dir"}
    sec["paragraphs"] = load_paragraphs(TEMPLATES / tid / "document" / entry["dir"])
    return sec


def remap_bullets(xml: str, mapping: dict) -> str:
    """Rewrite <w:ilvl/><w:numId/> pairs: {"1/4": "0/2"} turns level 1 of list 4 into level 0 of list 2."""
    def sub(m):
        target = mapping.get("%s/%s" % (m.group(1), m.group(3)))
        if not target:
            return m.group(0)
        lvl, num = target.split("/")
        return '<w:ilvl w:val="%s"/>%s<w:numId w:val="%s"/>' % (lvl, m.group(2), num)

    return re.sub(r'<w:ilvl w:val="(\d+)"/>(\s*)<w:numId w:val="(\d+)"/>', sub, xml)


class RelsMerger:
    """Copies external-hyperlink relationships of borrowed paragraphs into the target rels."""

    def __init__(self, target_rels: str):
        self.rels = target_rels
        used = [int(n) for n in re.findall(r'Id="rId(\d+)"', target_rels)]
        self.next_id = max(used + [0]) + 1
        self.cache = {}  # (source template, old id) -> new id
        self.added = []

    def remap(self, src_tid: str, xml: str) -> str:
        src_rels = read_rels(src_tid)

        def sub(m):
            attr, old = m.group(1), m.group(2)
            key = (src_tid, old)
            if key not in self.cache:
                rel = re.search(r'<Relationship Id="%s"[^>]*/>' % old, src_rels)
                if not rel or 'TargetMode="External"' not in rel.group(0):
                    raise SystemExit(f"Cannot borrow {old} from {src_tid}: only external hyperlinks are supported")
                new = "rId%d" % self.next_id
                self.next_id += 1
                self.cache[key] = new
                self.added.append(rel.group(0).replace('Id="%s"' % old, 'Id="%s"' % new, 1))
            return 'r:%s="%s"' % (attr, self.cache[key])

        return re.sub(r'r:(id|embed|link)="(rId\d+)"', sub, xml)

    def result(self) -> str:
        if not self.added:
            return self.rels
        return self.rels.replace("</Relationships>", "".join(self.added) + "</Relationships>")


def read_rels(tid: str) -> str:
    return read(TEMPLATES / tid / "package" / RELS_PATH)


def borrowed_section(entry: dict, merger: RelsMerger) -> dict:
    inc = entry["include"]
    src_tid = inc["template"]
    src_entry = next((s for s in manifest(src_tid)["sections"] if s.get("id") == inc["section"] and "include" not in s), None)
    if src_entry is None:
        raise SystemExit(f"include: {src_tid}/{inc['section']} not found (or is itself borrowed)")
    sec = native_section(src_tid, src_entry)
    for p in sec["paragraphs"]:
        p["xml"] = remap_bullets(p["xml"], inc.get("numPrMap", {}))
        p["xml"] = merger.remap(src_tid, p["xml"])
    for k, v in entry.items():          # overrides such as "group" or "name"
        if k != "include":
            sec[k] = v
    return sec


# --------------------------------------------------------------- template
def resolve_template(tid: str) -> dict:
    """Everything the app needs for one template (package as bytes, document as strings)."""
    m = manifest(tid)
    doc_dir = TEMPLATES / tid / "document"
    package = load_package(tid)
    merger = RelsMerger(package[RELS_PATH].decode("utf-8"))

    sections = [borrowed_section(e, merger) if "include" in e else native_section(tid, e)
                for e in m["sections"]]
    package[RELS_PATH] = merger.result().encode("utf-8")

    header, footer = m["header"], m["footer"]
    document = {
        "prefix": read(doc_dir / "prefix.xml"),
        "suffix": read(doc_dir / "suffix.xml"),
        "header": {"customerLineAfter": header["customerLineAfter"],
                   "paragraphs": load_paragraphs(doc_dir / header["dir"])},
        "sections": sections,
        "footer": {"paragraphs": load_paragraphs(doc_dir / footer["dir"])},
    }
    if "totalPriceBeforeText" in footer:
        document["footer"]["totalPriceBeforeText"] = footer["totalPriceBeforeText"]
    return {"id": m["id"], "label": m["label"], "filePrefix": m["filePrefix"],
            "pricing": m["pricing"], "package": package, "document": document}


def to_data(resolved: dict) -> dict:
    out = dict(resolved)
    out["package"] = {k: base64.b64encode(v).decode("ascii") for k, v in resolved["package"].items()}
    return out


# ------------------------------------------------------------------ build
def jszip_tag() -> str:
    vendored = ROOT / "vendor" / "jszip.min.js"
    if vendored.exists():
        print("  JSZip: inlined from vendor/ (works offline)")
        return "<script>\n" + read(vendored).replace("</script", "<\\/script") + "\n</script>"
    print("  JSZip: loaded from CDN (put jszip.min.js in vendor/ for offline use)")
    return JSZIP_CDN


def data_script(data: dict) -> str:
    # "<" escaped so the JSON can never close the <script> element early
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    return '<script type="application/json" id="qg-data">' + payload + "</script>"


def build() -> Path:
    html = read(SRC / "index.html")
    css = "\n".join(read(SRC / "css" / f) for f in CSS_FILES)
    js = "\n".join("/* ---- %s ---- */\n%s" % (f, read(SRC / "js" / f)) for f in JS_FILES)
    data = {"order": TEMPLATE_ORDER,
            "templates": {tid: to_data(resolve_template(tid)) for tid in TEMPLATE_ORDER}}

    html = html.replace("<!-- build:jszip -->", jszip_tag())
    html = html.replace("<!-- build:css -->", css)
    html = html.replace("<!-- build:data -->", data_script(data))
    html = html.replace("<!-- build:js -->", js)

    DIST.mkdir(exist_ok=True)
    out = DIST / "quote-generator.html"
    out.write_text(html, encoding="utf-8")
    return out


if __name__ == "__main__":
    print("Building…")
    out = build()
    print("  ->", out.relative_to(ROOT), "(%d KB)" % (out.stat().st_size // 1024))
    sys.exit(0)
