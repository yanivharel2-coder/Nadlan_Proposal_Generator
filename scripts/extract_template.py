#!/usr/bin/env python3
"""Import an edited Word file back into /templates/<id> (the reverse of the build).

    python scripts/extract_template.py path/to/edited.docx [--template <id>] [--section <id>]

--template picks templates/<id>/ (default: general).
Without --section only the package parts (styles, header/footer, media, ...) are refreshed:
this is what you want after changing the logo, fonts or page layout in Word.

With --section <id> the body paragraphs of that one section are also rewritten from the
docx. In that mode the docx must contain *only that section's paragraphs* in its body
(copy them into an empty document first), otherwise the wrong text would be imported.

Always review `git diff` afterwards, then run: python -m unittest discover -s tests
"""
import argparse
import re
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TEMPLATES = ROOT / "templates"
TAG = re.compile(r"<(/?)w:p(?=[\s>/])[^>]*?(/?)>")


def split_top_level_paragraphs(body: str) -> list:
    """Cut the body into its top-level <w:p>…</w:p> elements (tracks nesting depth)."""
    out, depth, start = [], 0, None
    for m in TAG.finditer(body):
        closing, selfclosing = m.group(1) == "/", m.group(2) == "/"
        if not closing:
            if depth == 0:
                start = m.start()
            if selfclosing:
                if depth == 0:
                    out.append(body[start:m.end()])
            else:
                depth += 1
        else:
            depth -= 1
            if depth == 0:
                out.append(body[start:m.end()])
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("docx")
    ap.add_argument("--template", default="general")
    ap.add_argument("--section")
    args = ap.parse_args()

    with zipfile.ZipFile(args.docx) as z:
        TEMPLATE = TEMPLATES / args.template
        pkg = TEMPLATE / "package"
        for name in z.namelist():
            if name == "word/document.xml" or name.endswith("/"):
                continue
            dest = pkg / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(z.read(name))
        print(f"package refreshed from {args.docx}")

        if args.section:
            doc = z.read("word/document.xml").decode("utf-8")
            body = doc[doc.index("<w:body>") + 8: doc.rindex("<w:sectPr")]
            paras = split_top_level_paragraphs(body)
            target = TEMPLATE / "document" / "sections" / args.section
            if not target.is_dir():
                print(f"unknown section dir: {target}", file=sys.stderr)
                return 1
            shutil.rmtree(target); target.mkdir()
            for i, xml in enumerate(paras, 1):
                (target / f"{i:02d}.xml").write_text(xml, encoding="utf-8", newline="")
            print(f"section {args.section}: {len(paras)} paragraphs written")
    return 0


if __name__ == "__main__":
    sys.exit(main())
