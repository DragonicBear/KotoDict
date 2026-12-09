import json

WORDS_JSON_PATH = "words.json"

def load_words_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)

def save_words_json(data, path):
    """Save as minified JSON (no unnecessary whitespace)."""
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))

def is_collab_entry(entry):
    for field in entry:
        if isinstance(field, str) and "【コラボ】" in field:
            return True
        if isinstance(field, list):
            for item in field:
                if isinstance(item, str) and "【コラボ】" in item:
                    return True
    return False

def main():
    print(f"Loading {WORDS_JSON_PATH}...")
    words_data = load_words_json(WORDS_JSON_PATH)
    print(f"Loaded {len(words_data)} entries.")

    filtered_data = [entry for entry in words_data if not is_collab_entry(entry)]
    removed = len(words_data) - len(filtered_data)

    print(f"Removed {removed} collaboration entries.")
    print(f"Remaining entries: {len(filtered_data)}")

    save_words_json(filtered_data, WORDS_JSON_PATH)
    print(f"Saved updated {WORDS_JSON_PATH}")

if __name__ == "__main__":
    main()