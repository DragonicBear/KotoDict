# KotoDict for LiveContainer

The ios branch packages an unsigned arm64 app for iOS 15+. The website remains on main. The build adds the companion to a temporary copy of the solver HTML and uses its prepared word, theme and kana indexes.

## Using the companion

- **Battle** accepts seven tiles. Enter fixed letters and leave one to four empty. Pick one unit per available position from the hand slots A–D. The board can also be copied from Solver. To paste a pattern use dots for holes.
- **Scan screenshot** accepts a selected picture or an image copied from Photos. Align the row, width and horizontal position. Each crop is processed locally by Apple Vision. Review the seven editable fields before applying. Japanese OCR requires iOS 16 or later. Use in-app import with LiveContainer, which does not register this guest as a Photos share extension.
- In **Quest & multiplayer**, mark filled tiles placed by teammates and select required guards or breakers for empty tiles. A named preset stores board, hand, gimmicks, teammate tiles, weakness, deck and ranking. Reusing a preset name updates it.
- **Units** searches by name, reading, kana or skill and filters by owned status, deck, element, race and ability. Expand a card for the Japanese source text. Deselect locked letters. An asterisk marks kana with an unlock requirement. Special Copy and Change letters are restricted to matching tiles. Blessing triggers are opt-in. Portraits load from Kotodaman DB online. Offline cards show kana.
- **Deck** manages rosters independently of quest presets and the solver’s kana loadouts. Load a starter or choose New, then add characters from Units. Select a roster member to set the leader or remove the unit. Save as new stores an ordered copy on this device. Update active edits the loaded preset, including its name. Loading a different preset asks before discarding unsaved roster changes. The board, current hand, and account-wide unlock choices stay unchanged.
- The Fire · Copy, Water · Change and Freezing starters each have 12 units with the named gimmick ability. They are examples from the full catalog. Check your collection and unlocks before using them.
- **EX skills** counts entries by skill type. Expand a group to see sources, priorities and Japanese effect descriptions. Duplicate counts describe how many copies the deck contains. They do not predict stacking or in-game activation. EX blessings and Charge skills are separate categories. Use the Has EX skills filter in Units to find providers.
- **Deck analysis** shows repeated letters, gimmick counts and the percentage of top one-tile continuations covered on the current board. Replacement ranking gives three points per shared enabled letter and two per shared ability. Use the owned filter for replacements you have. Exporting transfers ordinary kana to the solver, replacing its twelve slots.
- **More** includes language, automatic appearance, tap feedback and dictionary status. Skill text stays in Japanese. The solver may still show English in some dynamic messages.

## Scoring limits

The solver enumerates placements without reusing a hand slot, counts contiguous dictionary hits involving a played tile, and keeps up to 15 placements. Each trigger must match a word spanning its unit. Conditions on one line are conjunctive, different lines are alternatives. Unsupported clauses and missing conditions are never counted. Balanced scoring adds combo count, twice the predicted Sugowaza count, twice the weakness matches and the number of required tiles involved in words. It does not predict damage, bonus combos, enemy effects, board transformations or turn order. Confirm traits and unlocks in game.

## Data and builds

Words and basic readings come from main. The iOS catalog workflow reuses scripts/update_characters.py for the [Kotodaman DB](https://www.kotodaman-db.com/) feed and reads public character pages by ID. It writes only catalog.json to the ios-catalog branch, leaving the site files and its update process intact. Changes to the scraper or a packaged app prompt a refresh. The scraper caches detail pages by ID, fills missing rows, revisits a bounded number of older entries and preserves previous data on errors. To refresh the bundled snapshot before building, run the following from the repository root after verifying the catalog workflow succeeded.

```sh
git fetch origin ios-catalog
git show FETCH_HEAD:catalog.json > ios/catalog.json
```

The app checks GitHub on startup, reconnect, foreground after a minute and every 15 minutes while active. More also offers a manual check. Each changed file is validated and saved atomically. Reload or reopen to apply downloads. Removing guest data removes downloaded copies and saved settings.

Build on Debian with Python, Pillow, ziglang 0.13.0, fonts-noto-cjk and lld-19. Browser checks also need Playwright and /usr/bin/chromium.

```sh
node --test tests/*.cjs
python -m unittest ios.test_catalog
LD64=ld64.lld-19 python ios/build.py
root=$PWD
dir=$(mktemp -d)
unzip -q KotoDict.ipa -d "$dir"
cd "$dir/Payload/KotoDict.app"
python "$root/ios/test_sync.py"
python "$root/ios/test_companion.py"
```

The tests simulate native bridge responses. Verify Vision, Photos, clipboard access, haptics and guest storage on an iOS device separately.
