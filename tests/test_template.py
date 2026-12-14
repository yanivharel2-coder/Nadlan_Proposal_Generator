"""Template integrity checks. Run: python -m unittest discover -s tests -v

They catch the mistakes that are easy to make when editing /templates by hand:
broken XML, a patch whose placeholder no longer exists, a missing media file,
a bullet id that the target document does not define, a dangling hyperlink id, ...
Every check runs against the *resolved* template (what the build really produces,
including borrowed sections).
"""
import importlib.util
import re
import unittest
import xml.dom.minidom as minidom
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("qg_build", ROOT / "scripts" / "build.py")
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)

TEMPLATE_IDS = build.TEMPLATE_ORDER
RESOLVED = {tid: build.resolve_template(tid) for tid in TEMPLATE_IDS}


def text_of(xml: str) -> str:
    return "".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", xml))


def all_paragraphs(tpl):
    d = tpl["document"]
    for p in d["header"]["paragraphs"] + d["footer"]["paragraphs"]:
        yield "header/footer " + p["file"], p["xml"]
    for s in d["sections"]:
        for p in s["paragraphs"]:
            yield f"{s['id']}/{p['file']}", p["xml"]


class EachTemplate(unittest.TestCase):
    def per_template(self):
        for tid in TEMPLATE_IDS:
            with self.subTest(template=tid):
                yield tid, RESOLVED[tid]

    # ---------------------------------------------------------------- manifest
    def test_manifest_basics(self):
        for tid, tpl in self.per_template():
            m = build.manifest(tid)
            self.assertEqual(m["id"], tid)
            ids = [s["id"] for s in tpl["document"]["sections"]]
            self.assertEqual(len(ids), len(set(ids)), "duplicate section id")
            self.assertIn(tpl["pricing"]["default"], tpl["pricing"]["modes"])
            self.assertTrue(set(tpl["pricing"]["modes"]) <= {"total", "perPackage"})
            self.assertIn("{price}", tpl["pricing"]["priceLine"])
            if "total" in tpl["pricing"]["modes"]:
                anchor = tpl["document"]["footer"].get("totalPriceBeforeText")
                self.assertTrue(anchor, "template allows a total price but has no totalPriceBeforeText")
                self.assertTrue(any(anchor in text_of(p["xml"]) for p in tpl["document"]["footer"]["paragraphs"]),
                                "totalPriceBeforeText not found in footer")
            files = [p["file"] for p in tpl["document"]["header"]["paragraphs"]]
            self.assertIn(tpl["document"]["header"]["customerLineAfter"], files)

    def test_every_section_has_paragraphs(self):
        for tid, tpl in self.per_template():
            for s in tpl["document"]["sections"]:
                self.assertTrue(s["paragraphs"], f"{s['id']} has no paragraphs")

    def test_patches_match_a_paragraph_and_use_known_fields(self):
        for tid, tpl in self.per_template():
            for s in tpl["document"]["sections"]:
                keys = {f["key"] for f in s.get("fields", [])}
                for patch in s.get("patches", []):
                    self.assertTrue(any(re.search(patch["find"], p["xml"]) for p in s["paragraphs"]),
                                    f"{s['id']}: placeholder {patch['find']!r} not found in any paragraph")
                    for tok in re.findall(r"\{(\w+)\}", patch["replace"]):
                        self.assertIn(tok, keys, f"{s['id']}: unknown field {{{tok}}}")

    def test_choice_fields_have_valid_default(self):
        for tid, tpl in self.per_template():
            for s in tpl["document"]["sections"]:
                for f in s.get("fields", []):
                    if f["type"] == "choice":
                        self.assertIn(f["default"], [o["value"] for o in f["options"]])

    def test_inline_price_paragraphs(self):
        for tid, tpl in self.per_template():
            for s in tpl["document"]["sections"]:
                price = s.get("price")
                if not price:
                    continue
                self.assertRegex(price["default"], r"^[\d,]+$", f"{s['id']}: default price")
                para = [p for p in s["paragraphs"] if p["file"] == price["paragraph"]]
                self.assertEqual(len(para), 1, f"{s['id']}: price paragraph {price['paragraph']} missing")
                self.assertIn("{{price}}", para[0]["xml"])
                others = [p for p in s["paragraphs"] if "{{price}}" in p["xml"]]
                self.assertEqual(len(others), 1, f"{s['id']}: exactly one paragraph may hold {{{{price}}}}")

    # ------------------------------------------------------------------- xml
    def test_every_paragraph_is_a_single_wellformed_w_p(self):
        for tid, tpl in self.per_template():
            root_tag = re.search(r"<w:document\b[^>]*>", tpl["document"]["prefix"]).group(0)
            ns = re.sub(r"^<w:document\b|>$", "", root_tag)
            for name, xml in all_paragraphs(tpl):
                try:
                    dom = minidom.parseString(f"<root {ns}>{xml}</root>".encode("utf-8"))
                except Exception as e:  # noqa: BLE001
                    self.fail(f"{tid}: {name}: {e}")
                kids = [n.tagName for n in dom.documentElement.childNodes if n.nodeType == n.ELEMENT_NODE]
                self.assertEqual(kids, ["w:p"], f"{tid}: {name}: must be exactly one <w:p>")

    def test_package_parts_wellformed(self):
        for tid, tpl in self.per_template():
            for path, data in tpl["package"].items():
                if path.endswith((".xml", ".rels")):
                    try:
                        minidom.parseString(data)
                    except Exception as e:  # noqa: BLE001
                        self.fail(f"{tid}: {path}: {e}")

    # --------------------------------------------------------------- package
    def test_content_types_cover_all_media_extensions(self):
        for tid, tpl in self.per_template():
            ct = tpl["package"]["[Content_Types].xml"].decode("utf-8")
            declared = {e.lower() for e in re.findall(r'Extension="([^"]+)"', ct)}
            for path in tpl["package"]:
                if path.startswith("word/media/"):
                    self.assertIn(path.rsplit(".", 1)[-1].lower(), declared, f"{tid}: {path}")

    def test_relationship_targets_exist(self):
        for tid, tpl in self.per_template():
            pkg = tpl["package"]
            for rels_path, data in pkg.items():
                if not rels_path.endswith(".rels"):
                    continue
                base = rels_path.replace("_rels/", "").rsplit("/", 1)[0] if "/" in rels_path.replace("_rels/", "") else ""
                base = Path(rels_path).parent.parent
                for target, mode in re.findall(r'Target="([^"]+)"(?:[^>]*TargetMode="([^"]+)")?', data.decode("utf-8")):
                    if mode == "External" or target.startswith(("http", "/")) or target.endswith("document.xml"):
                        continue   # document.xml is generated at build time
                    resolved = (base / target).as_posix()
                    # normalise "../customXml/item1.xml"
                    parts = []
                    for seg in resolved.split("/"):
                        if seg == "..":
                            parts.pop()
                        elif seg not in ("", "."):
                            parts.append(seg)
                    self.assertIn("/".join(parts), pkg, f"{tid}: {rels_path} -> missing {target}")

    # ---------------------------------------- references inside the paragraphs
    def test_document_relationship_ids_exist(self):
        """Hyperlinks/images in any paragraph must have a relationship (borrowed ones get remapped)."""
        for tid, tpl in self.per_template():
            rels = tpl["package"]["word/_rels/document.xml.rels"].decode("utf-8")
            known = set(re.findall(r'Id="(rId\d+)"', rels))
            self.assertEqual(len(known), len(re.findall(r'Id="rId\d+"', rels)), f"{tid}: duplicate relationship Id")
            for name, xml in all_paragraphs(tpl):
                for rid in re.findall(r'r:(?:id|embed|link)="(rId\d+)"', xml):
                    self.assertIn(rid, known, f"{tid}: {name} uses {rid} which is not in document.xml.rels")

    def test_bullet_ids_defined_in_numbering(self):
        for tid, tpl in self.per_template():
            numbering = tpl["package"]["word/numbering.xml"].decode("utf-8")
            defined = set(re.findall(r'<w:num w:numId="(\d+)"', numbering))
            for name, xml in all_paragraphs(tpl):
                for n in re.findall(r'<w:numId w:val="(\d+)"/>', xml):
                    if n != "0":
                        self.assertIn(n, defined, f"{tid}: {name} uses numId {n} which numbering.xml lacks")

    def test_styles_used_exist(self):
        for tid, tpl in self.per_template():
            styles = tpl["package"]["word/styles.xml"].decode("utf-8")
            defined = set(re.findall(r'<w:style [^>]*w:styleId="([^"]+)"', styles))
            for name, xml in all_paragraphs(tpl):
                for st in re.findall(r'<w:(?:p|r)Style w:val="([^"]+)"', xml):
                    self.assertIn(st, defined, f"{tid}: {name} uses style {st}")

    def test_header_images_are_packaged(self):
        for tid, tpl in self.per_template():
            self.assertTrue([p for p in tpl["package"] if p.startswith("word/media/")], f"{tid}: no media in package")


class BorrowingTests(unittest.TestCase):
    def test_borrowed_sections_keep_source_text_and_fields(self):
        gen = {s["id"]: s for s in RESOLVED["general"]["document"]["sections"]}
        eilat = {s["id"]: s for s in RESOLVED["eilat"]["document"]["sections"]}
        borrowed = [e["include"]["section"] for e in build.manifest("eilat")["sections"] if "include" in e]
        self.assertTrue(borrowed)
        for sid in borrowed:
            s, src = eilat[sid], gen[sid]
            self.assertEqual(s["name"], src["name"])
            self.assertEqual(s.get("fields"), src.get("fields"))
            self.assertEqual(s.get("patches"), src.get("patches"))
            self.assertEqual([text_of(p["xml"]) for p in s["paragraphs"]],
                             [text_of(p["xml"]) for p in src["paragraphs"]])

    def test_native_eilat_section_with_a_general_id_is_not_overwritten(self):
        """Eilat has its own 'שולחן עגול'; it must not be replaced by the general one."""
        eilat = {s["id"]: s for s in RESOLVED["eilat"]["document"]["sections"]}
        if "shulchan_agol" in eilat:
            self.assertIn("price", eilat["shulchan_agol"])

    def test_borrowed_hyperlinks_are_copied_not_shared(self):
        eilat_rels = RESOLVED["eilat"]["package"]["word/_rels/document.xml.rels"].decode("utf-8")
        self.assertIn("nadlancenter.co.il", eilat_rels)
        self.assertIn("calcalist.co.il", eilat_rels)


if __name__ == "__main__":
    unittest.main()
