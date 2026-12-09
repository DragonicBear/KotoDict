"""Refresh KotoDict's unit list from the Kotodaman DB character search feed."""

import json
from html import unescape
from pathlib import Path
from urllib.request import Request, urlopen

CATALOG = Path(__file__).resolve().parents[1] / "characters.json"
URL = ("https://www.kotodaman-db.com/wp-content/themes/"
       "cocoon-child-master/lib/character-search/all_characters_search.json")


def clean_units(entries):
    if not isinstance(entries, list) or not entries:
        raise ValueError("Expected a nonempty character list")

    result = []
    seen_ids = set()
    for entry in entries:
        unit_id = entry["id"]
        if not unit_id or unit_id in seen_ids:
            raise ValueError(f"Missing or duplicate unit ID: {unit_id!r}")
        seen_ids.add(unit_id)

        # Match the original scraper: strip one title, keep later separators.
        name = unescape(entry["name"]).split("・", 1)[-1].strip()
        chars = entry["chars"]
        if not name or not isinstance(chars, list) or not chars:
            raise ValueError(f"Missing name or characters for unit {unit_id}")
        values = [char["val"] for char in chars]
        if not all(isinstance(value, str) and value.strip() for value in values):
            raise ValueError(f"Invalid character value for unit {unit_id}")
        result.append({"name": name, "hiragana": "".join(dict.fromkeys(values))})
    return result


def main():
    request = Request(URL, headers={
        "User-Agent": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                       "AppleWebKit/537.36 (KHTML, like Gecko) "
                       "Chrome/120.0.0.0 Safari/537.36"),
        "Referer": "https://www.kotodaman-db.com/?post_type=character",
    })
    with urlopen(request, timeout=60) as response:
        units = clean_units(json.load(response))

    original = CATALOG.read_bytes()
    existing = json.loads(original)
    if len(units) < len(existing):
        raise ValueError(f"Feed shrank from {len(existing)} to {len(units)} units")
    if units == existing:
        print(f"Already up to date ({len(units)} units)")
        return

    newline = "\r\n" if b"\r\n" in original else "\n"
    output = json.dumps(units, ensure_ascii=False, indent=2).replace("\n", newline)
    temporary = CATALOG.with_suffix(".json.tmp")
    temporary.write_bytes(output.encode("utf-8"))
    temporary.replace(CATALOG)
    print(f"Updated catalog from {len(existing)} to {len(units)} units")


if __name__ == "__main__":
    main()
