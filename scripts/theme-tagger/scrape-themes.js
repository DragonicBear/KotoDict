// scrape-themes.js
//
// Fetches every "permanent" theme page from kotodaman.gamehinotori.com
// (the list in themes.json — event/collab themes are deliberately excluded,
// since 【コラボ】-tagged words in words.json already tell us what's a collab word)
// and extracts the (kanji-surface, hiragana-reading) pairs shown in each
// theme's word tables.
//
// Output: theme-words.json
//   { "赤いもの": [{"surface":"赤","reading":"あか"}, ...], "青いもの": [...], ... }
//
// Run with: node scrape-themes.js
// Safe to re-run: already-scraped themes are skipped (cached in ./cache/).

const fs = require('fs');
const path = require('path');
const cheerio = require('cheerio');
const fetch = require('node-fetch');
const pLimit = require('p-limit');

const THEMES = require('./themes.json');
const CACHE_DIR = path.join(__dirname, 'cache');
const OUT_FILE = path.join(__dirname, 'theme-words.json');
const CONCURRENCY = 2; // be polite to the site
const DELAY_MS = 400;

if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchThemePage(id, retries = 3) {
  const cacheFile = path.join(CACHE_DIR, `${id}.html`);
  if (fs.existsSync(cacheFile)) {
    return fs.readFileSync(cacheFile, 'utf8');
  }
  const url = `https://kotodaman.gamehinotori.com/theme/${id}`;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (theme-tagger script)' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      fs.writeFileSync(cacheFile, html, 'utf8');
      return html;
    } catch (err) {
      console.warn(`  [theme ${id}] attempt ${attempt} failed: ${err.message}`);
      if (attempt === retries) throw err;
      await sleep(1000 * attempt);
    }
  }
}

// Theme navigation is repeated on every page. Only captioned word tables
// for the requested theme contain evidence of a word's membership.
function parseWordCells(html, themeName) {
  const $ = cheerio.load(html);
  const pairs = [];
  const captions = $('table > caption').filter((_, el) =>
    /^word[2-7]$/.test(el.attribs.id || '') &&
    $(el).text().trim().startsWith(themeName + 'のテーマ')
  );
  if (!captions.length) throw new Error('Missing word tables for ' + themeName);

  captions.each((_, caption) => {
    $(caption).parent().find('td.word').each((_, cell) => {
      const surface = $(cell).find('p.word_fuku_disp').first().text().trim();
      const reading = $(cell).find('span').first().text().trim();
      if (!surface && !reading) return; // padding cell
      if (!surface || !reading) throw new Error('Incomplete word cell in ' + themeName);
      pairs.push({ surface, reading });
    });
  });
  return pairs;
}

async function main() {
  const limit = pLimit(CONCURRENCY);
  const result = {};
  let done = 0;

  await Promise.all(
    THEMES.map((theme) =>
      limit(async () => {
        try {
          const html = await fetchThemePage(theme.id);
          const pairs = parseWordCells(html, theme.name);
          result[theme.name] = pairs;
          done++;
          console.log(`[${done}/${THEMES.length}] ${theme.name} (id=${theme.id}): ${pairs.length} words`);
          await sleep(DELAY_MS);
        } catch (err) {
          console.error(`FAILED theme ${theme.name} (id=${theme.id}): ${err.message}`);
          throw err;
        }
      })
    )
  );

  fs.writeFileSync(OUT_FILE, JSON.stringify(result, null, 2), 'utf8');
  console.log(`\nWrote ${OUT_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
