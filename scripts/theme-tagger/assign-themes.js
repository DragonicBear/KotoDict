// assign-themes.js
//
// Matches every entry in words.json against theme-words.json (produced by
// scrape-themes.js) and assigns theme(s) to each entry.
//
// Rules:
//  - Keep named themes on imported 【コラボ】 rows. Use コラボ as a
//    fallback for older entries without a named collaboration.
//  - A words.json entry can bundle several orthographic variants of the same
//    reading in one surface string, separated by "・" (e.g. "相槌・相鎚").
//    Each variant is matched independently against (surface, reading) pairs
//    from the theme lists, so different kanji sharing a reading are
//    disambiguated correctly, and a variant found in several themes picks up
//    all of them.
//  - Kana-only words match purely on (surface, reading), so if the same kana
//    form legitimately appears on multiple theme pages, all of those themes
//    are attached.
//  - Words matching no theme get an empty themes array (left for review).
//
// Input:  words.json (KotoDict format), theme-words.json
// Output: words.themed.json
//
// Run with: node assign-themes.js path/to/words.json

const fs = require('fs');
const path = require('path');

const wordsPath = process.argv[2] || path.join(__dirname, 'words.json');
const themeWordsPath = path.join(__dirname, 'theme-words.json');
const outPath = path.join(__dirname, 'words.themed.json');

const words = JSON.parse(fs.readFileSync(wordsPath, 'utf8'));
const themeWords = JSON.parse(fs.readFileSync(themeWordsPath, 'utf8'));

// Build reverse index: "surface|reading" -> Set(themeNames)
const index = new Map();
for (const [themeName, pairs] of Object.entries(themeWords)) {
  for (const { surface, reading } of pairs) {
    const key = `${surface}|${reading}`;
    if (!index.has(key)) index.set(key, new Set());
    index.get(key).add(themeName);
  }
}

function themesFor(surface, reading) {
  const key = `${surface}|${reading}`;
  const set = index.get(key);
  return set ? [...set] : [];
}

let collabCount = 0;
let matchedCount = 0;
let unmatchedCount = 0;

const out = words.map((entry) => {
  const [reading, meta, len, surfaceGroup] = entry;
  const themesSet = new Set();
  let isCollab = false;

  for (const rawSurface of surfaceGroup) {
    if (rawSurface.includes('【コラボ】')) {
      isCollab = true;
      continue;
    }
    // split bundled orthographic variants: "相槌・相鎚" -> ["相槌","相鎚"]
    const variants = rawSurface.split('・').map((s) => s.trim()).filter(Boolean);
    // also try the raw (unsplit) string, in case "・" is a literal part of a word
    const candidates = new Set([rawSurface, ...variants]);
    for (const candidate of candidates) {
      for (const t of themesFor(candidate, reading)) themesSet.add(t);
    }
  }

  let themes;
  if (isCollab) {
    const previous = entry[4] || [];
    themes = previous.length ? [...new Set(previous)] : ['コラボ'];
    collabCount++;
  } else {
    themes = [...themesSet];
    if (themes.length) matchedCount++;
    else unmatchedCount++;
  }

  return [reading, meta, len, surfaceGroup, themes];
});

fs.writeFileSync(outPath, JSON.stringify(out), 'utf8');

console.log(`Total entries:   ${words.length}`);
console.log(`Collab-tagged:   ${collabCount}`);
console.log(`Theme-matched:   ${matchedCount}`);
console.log(`Unmatched:       ${unmatchedCount}`);
console.log(`\nWrote ${outPath}`);
