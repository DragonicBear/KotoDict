"""Manually merge a named Gaccag theme. Example: python3 scripts/import_collab.py ブルーロック"""

import argparse
from html.parser import HTMLParser
import json
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import urlencode
from urllib.request import Request, urlopen

BASE = "https://gaccag.com/kotodaman/dictionary/"
LIMIT = 150
KANA = "".join(chr(i) for i in range(ord("ぁ"), ord("ん") + 1))


class ThemeMenu(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_menu = False
        self.value = None
        self.label = ""
        self.options = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "select":
            self.in_menu = attrs.get("name") == "thema"
        elif self.in_menu and tag == "option":
            self.value = attrs.get("value")
            self.label = ""

    def handle_data(self, data):
        if self.value is not None:
            self.label += data

    def handle_endtag(self, tag):
        if tag == "option" and self.value is not None:
            if self.value.isdecimal() and self.value != "0":
                self.options[self.label.strip()] = self.value
            self.value = None
        if tag == "select":
            self.in_menu = False


def fetch(relative):
    request = Request(BASE + relative, headers={
        "Referer": BASE, "X-Requested-With": "XMLHttpRequest",
        "User-Agent": "Mozilla/5.0 (KotoDict collab importer)",
    })
    with urlopen(request, timeout=30) as response:
        return response.read().decode("utf-8")


def theme_rows(theme_id, length, prefix=""):
    query = urlencode(dict(word=prefix or " ", mode="left", length=length,
                           order="count", thema=theme_id, aimai=0, sugowaza=0, v=3))
    data = json.loads(fetch("search.php?" + query))
    if data.get("empty") == "検索結果がありません" and "item" not in data:
        return
    rows = data["item"]
    if not isinstance(rows, list):
        raise ValueError("Unexpected Gaccag response")
    for row in rows:
        reading, surface = row["KANA"], row["DISP"]
        if (len(reading) != length or row["KANA_LEN"] != length
                or not reading.startswith(prefix) or not all(c in KANA for c in reading)
                or not isinstance(surface, str) or not surface.strip() or "<" in surface):
            raise ValueError(f"Unexpected Gaccag word: {row!r}")

    if len(rows) >= LIMIT:
        if len(prefix) == length:
            raise ValueError(f"Gaccag capped even the exact reading {prefix!r}")
        for kana in KANA:
            yield from theme_rows(theme_id, length, prefix + kana)
    else:
        for row in rows:
            yield row["KANA"], row["DISP"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("theme", help="exact Japanese theme label from the Gaccag dropdown")
    parser.add_argument("--words", type=Path, help="target KotoDict words.json")
    parser.add_argument("--dry-run", action="store_true", help="report changes without writing")
    args = parser.parse_args()
    menu = ThemeMenu()
    menu.feed(fetch(""))
    if args.theme not in menu.options:
        parser.error(f"{args.theme!r} is unavailable in Gaccag's current theme dropdown")
    default = Path(__file__).resolve().parents[1] / "words.json"
    path = args.words or (default if default.exists() else Path("words.json"))
    original = path.read_bytes()
    words = json.loads(original)
    index = {}
    for row in words:
        reading, _, _, surfaces, themes = row
        if not isinstance(surfaces, list) or not isinstance(themes, list):
            raise ValueError("Expected a five-field KotoDict dictionary")
        for surface in surfaces:
            index.setdefault((reading, surface), []).append(row)

    pairs = set()
    for length in range(2, 8):
        pairs.update(theme_rows(menu.options[args.theme], length))
    if not pairs:
        raise ValueError("Selected theme returned no words")

    added = tagged = 0
    for reading, surface in sorted(pairs):
        existing = index.get((reading, surface))
        if existing:
            for row in existing:
                if args.theme not in row[4]:
                    row[4].append(args.theme)
                    tagged += 1
        else:
            words.append([reading, "", len(reading), [surface], [args.theme]])
            added += 1

    if (added or tagged) and not args.dry_run:
        with NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
            temp = Path(tmp.name)
        try:
            temp.write_text(json.dumps(words, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            temp.chmod(path.stat().st_mode)
            if path.read_bytes() != original:
                raise ValueError("Dictionary changed during import. Run again.")
            temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)
    print(f"{args.theme}: {len(pairs)} distinct entries, {added} new, {tagged} existing rows to tag."
          + (" Dry run." if args.dry_run else ""))


if __name__ == "__main__":
    main()
