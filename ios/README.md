# KotoDict for LiveContainer

The ios branch packages an unsigned arm64 app for iOS 15+. The website remains on main. The build adds the companion to a temporary copy of the solver HTML and uses its prepared word, theme and kana indexes.

## Using the companion

The app stays at 100% zoom while adapting to screen width and orientation. Pinching and double-tapping leave the page scale unchanged. Use the bottom tabs to switch screens. Scroll down to shrink the floating bar to five icons. Scroll up or switch tabs to see labels again. The bar keeps its position above the home indicator and follows the device’s Reduce Motion preference. **Words** opens a standalone dictionary. Enter kana or romaji, use a hyphen per unknown kana or surround a whole word with double quotes. Tap the bookmark beside the input to save a pattern. Saved patterns and search preferences carry over from Solver. Turn on **Use current deck** to fill each hyphen with a different unit from the Deck tab. For example, `し--` needs two units. With no hyphens the deck must supply the entire word, and a blank search lists all words it can form. The filter remembers its setting and uses the current forms and enabled letters without Copy and Change tile effects. **Change Letter EX** permits one additional wildcard even if the deck has no matching letter. This planning option is independent of your Battle EX inventory.

- **Battle** accepts seven tiles. Enter fixed letters, leaving one to four empty. Tap a hand slot and choose from the active deck, owned units or all units without leaving Battle. A–D searches the hand and any selected Search swap. Full Deck combines the active roster with A–D, even if a hand unit was picked outside the roster. It ranks moves by hand count first and then by the chosen score. A–D mark the current hand and #1–#12 identify the other roster slots. A unit can be used once. The picker excludes current hand units and units already played on the trial board.
- **Battle results** show the themes of all words spanning each unit’s tile. Tap a word to see its themes and highlight its tiles. Tap the same word again to dismiss it.
- **Scan screenshot** accepts a selected picture or an image copied from Photos. The scanner estimates the row from the seven tile rims. Adjust the sliders if needed. It isolates kana, checks for empty circles, and uses Apple Vision plus local font matching. Review and correct the editable letters before applying. Japanese Vision support requires iOS 16 or later. With a deck loaded, align the gold boxes over the large hand kana. The scanner straightens the curved mini letters for every hand slot and compares them with the whole deck using Vision and a local font comparison. It checks both full sequences with repeats and playable kana. A strong mini-letter match can identify a unit even if the large kana is missing or misread. Element colour and the large letter help with ambiguous readings. The large letter may be any selectable kana. Edit the Mini letters field to correct the sequence. Changing the large kana manually restricts suggestions to units that can play it. Equal assignments stay unselected. Effects, colour shifts, and small or cropped lettering can reduce accuracy. Add extra kana to narrow choices or choose a unit manually. Unselected slots keep their old units. Apply the board alone, hand alone or both. Screenshots stay on the device.
- **Played tiles** are suggested from board colours and kana. The scanner samples the interior separately from the gold rim and checks the active deck and previous hand. It favours previous hand members and primary kana. Equal matches require manual selection. Tap a suggestion to change it, tap Remove to keep a fixed letter, or tap Unit below a missed placement to pick its character. Starred matches include its kana. The picker also allows other units for changed letters. Board-only scanning works without a deck. Applying a board treats marked tiles as temporary trial placements and excludes them from hand suggestions. Their final kana are accepted as observed. Mark any spent EX separately. Empty spaces and played units together can occupy up to four tiles.
- **Gimmick** buttons under each tile offer placement hazards for empty spaces and blocks for fixed letters. Changing between a fixed and empty tile clears an incompatible gimmick.
- **Quest boards** stores multiple layouts per quest. Create a quest with the first board, enter the next layout, then tap Add current board. Tap a saved layout to switch. Update and delete require a second tap. Deleting the last board removes the quest. Older single-board presets migrate to one board. Board changes restore kana, compatible gimmicks and weakness while keeping the current roster, hand and ranking.
- **Units** shows the database ID and release date. Newest first is the default. You can reverse the date order, sort numerically by ID in either direction or use the existing tier and collab options. Undated entries appear last in date sorts. The app remembers the selected order. Search by name, ID (with or without #), reading, kana or skill and filter by owned status, deck, element, race, group and ability. The group filter uses the catalog spelling. Text search accepts both 彩々の人 and 彩々のひと. Expand a card for the Japanese source text. Deselect locked letters. An asterisk marks kana with an unlock requirement. Special Copy and Change letters are restricted to matching tiles. Blessing triggers are opt-in. Viewed portraits are saved in the guest Library. Cards without a saved or available portrait show kana.
- **More → Download all portraits** saves the catalog's unique portrait URLs, including alternate forms. Keep the app open. Two downloads run at a time. Pause and resume in More. A restart keeps completed files. Failed images can be retried, and an updated image URL counts as a new file. Kotodaman DB supplies the pictures and may use placeholders. Removing guest data deletes the saved images.
- **Element and tier colours** follow the game palette in Units, Deck and the Battle hand picker. Both labels on a collaboration unit keep their own colours. The palette adapts to light and dark mode.
- **By tier** sorts Standard → Special → Legend → Grand → Collab → Dream → Miracle. Dual-tier units use the later tier for sorting and both labels for filtering. Collab tags use known event names and can overlap another tier. Newly added series may need a catalog update.
- **Switch form** appears when a Mode Shift target matches a unique full name. Both forms share one collection entry, combo settings and EX usage. Switch from a card or a selected deck member. The active deck and hand follow the change. Presets retain their saved forms until updated. Kana unlocks are form-specific. Edit +combo blessings on collapsed cards or in Deck.
- **Deck** manages rosters independently of quest presets. Load a saved deck or choose New, then add characters from Units. Each tile lists gimmick coverage. Select a member to read passive abilities, mark an unlocked combo blessing, preview a leader skill, set the leader or remove the unit. The skill panel follows the active leader and lists every Charge provider and available cost. Save as new stores an ordered copy on this device. Update active edits the loaded preset, including its name. Loading a different preset asks before discarding unsaved roster changes. The board and account-wide unlock choices stay unchanged. Hand units follow the loaded forms.
- **EX skills** counts entries by skill type. Expand a group to see sources, priorities and Japanese effect descriptions. Duplicate counts describe how many copies the deck contains. They do not predict stacking or in-game activation. EX blessings and Charge skills are separate categories. The EX skills, Charge and +Combo filters in Units can be combined.
- **Deck analysis** shows repeated letters, gimmick counts and the percentage of top one-tile continuations covered on the current board. Replacement ranking gives three points per shared enabled letter and two per shared ability. Use the owned filter for replacements you have.
- **More** includes language, automatic appearance, tap feedback and dictionary status. Skill text stays in Japanese. The solver may still show English in some dynamic messages.

## Try placements

In Battle, enter the fixed tiles and choose your hand or Full Deck. Tap an open tile on the trial board below Find moves, choose a unit and tap a kana. Small text on each kana previews new words. A star marks an EX requirement. All Letters has a separate expandable list. You can also tap an unplaced letter on any suggested move to try that unit and letter.

Playing a kana opens the next vacant tile to the right, wrapping back to the first opening when needed. Tap any open tile to choose a different order. A played unit leaves your hand and stays on the board for scoring. Choose another remaining unit, or tap **Draw for B** (for example) to fill the spent slot with the replacement you drew in game. You can also use **Draw unit** in the hand. The first replacement is B2 and the next is B3. These temporary draws are excluded from the saved hand. Undoing a placement returns the played unit, and Reset restores the starting hand.

**Words now** shows dictionary matches spanning played tiles, even with an incomplete hand. Previews respect walls. The ranked list automatically recalculates full moves from the remaining units and letters, checking all gimmick and EX constraints. A partial word can exist even when no complete move is possible.

Tap a trial tile to edit or remove it. Undo restores the preceding trial and Reset starts over. Trials are local to the current Battle screen. Changing the board, gimmicks or EX availability clears hypothetical plays. Confirmed screenshot placements stay until removed, overwritten, reset or advanced to the next turn. They never change saved quests or consume an EX in the app.

## EX skills in Battle

**EX left** counts unspent skill copies. Deck counts roster members. Battle also includes extra hand units and draws, counting each provider once. Select the skill and provider under **EX used this turn**. The planner allows one EX per turn. Choosing a different provider corrects the current turn and choosing None undoes the mark. **Next turn** clears the turn and Search choice while keeping spent copies unavailable. The counter persists locally across reloads and roster changes. Open **Manage EX skills** to restore one copy or **Reset EX for new battle**. The suggestion checkboxes are independent of the count. Trial placements never spend an EX. A used-turn flag from v1.9 has no provider, so select one to include that use in the count.

- All Letters changes one unit’s kana while retaining its own guards and breakers.
- Grant All Guards protects one unit and gives it breaker coverage. This groups 全ギミック対応 and 全ギミック付与 together while retaining separate bonus effects. The same adjacency and word rules still apply.
- Search in A–D mode uses only a candidate you select from the offered units. The solver identifies the hand slot to swap. Full Deck already considers all roster members as possible draws.
- Draw Control and Act Again are shown for reference. The solver does not predict future draws, repeated damage or EX buffs.

## Scoring limits

The solver enumerates placements without reusing a hand slot, counts contiguous dictionary hits involving a played tile, and keeps up to 15 placements. Each trigger must match a word spanning its unit. Conditions on one line are conjunctive, different lines are alternatives. Unsupported clauses and missing conditions are never counted. Balanced scoring adds combo count, twice the predicted Sugowaza count, twice the weakness matches and gimmick hits. Each placed unit participating in at least one word contributes its passive combo bonus and enabled combo blessing once. Combo thresholds use this same total. Group-dependent passives check the active roster, including the provider if it is in that roster. For a raid-only bonus, enable Apply raid bonuses in Battle. This setting appears when an eligible unit is in the search pool. An unrecognized passive condition contributes zero. Combo blessings are off by default and independent of Sugowaza unlocks. For an unnumbered blessing such as 西尾錦, enter the unlocked bonus from the game. The planner does not predict damage, enemy effects, board transformations or turn order. Confirm traits and unlocks in game.

### Gimmick planning rules

Based on [GameWith’s Kotodaman gimmick guide](https://gamewith.jp/kotodaman/article/show/100531) and the requested guard-first strategy, the planner searches for protected moves. Some valid in-game moves that accept damage or use transformations are intentionally excluded.

- Copy, Change, Landmine, Weakening and Balloon require a matching guard on the placement. Super traits satisfy regular requirements. Special kana remain restricted to matching tiles.
- Shield, Heal, Freeze, Smash and Wall require at least one adjacent matching breaker sharing a word with the fixed tile. The hit count reports matching words rather than durability loss. A Wall allows words starting or ending there but blocks crossing words even with a breaker. Clear its marking once it falls. Freeze can prevent adjacent units acting until the block breaks.
- When a word touches Needle, adjacent units need guards. Shock checks everyone participating in each touching word. Laser assumes the indicated direction extends to the board edge and requires the closest guard first. Stage-specific ranges, block durability, damage, and within-turn transitions are not inferred.

## Data and builds

Words and basic readings come from main. The iOS catalog workflow reuses scripts/update_characters.py for the [Kotodaman DB](https://www.kotodaman-db.com/) feed and reads public character pages by ID. It writes only catalog.json to the ios-catalog branch, leaving the site files and its update process intact. Changes to the scraper or a packaged app prompt a refresh. The scraper caches detail pages by ID, fills missing rows, revisits a bounded number of older entries and preserves previous data on errors. To refresh the bundled snapshot before building, run the following from the repository root after verifying the catalog workflow succeeded.

```sh
git fetch origin ios-catalog
git show FETCH_HEAD:catalog.json > ios/catalog.json
```

The app reads bundled and cached dictionaries locally. **More → Check for updates** fetches the live Kotodaman DB character search JSON for names, readings, release dates, groups, tiers, gimmicks and portrait URLs. The app saves this separately and merges it by ID at startup. It also checks GitHub for main/words.json, main/characters.json and ios-catalog/catalog.json. Details such as Sugowaza and EX descriptions for newly added units become available after the GitHub catalog workflow reads their pages. Refreshes are manual. The native iOS client checks both GitHub branches independently. It requests a specific revision first to avoid stale branch downloads, then falls back to the branch path if needed. If GitHub's version list is unavailable the app requests the raw files directly, which may use more data. Each changed file is checked against available metadata, validated and saved atomically. The status for each file appears in More. A failed download leaves the corresponding local data in place. Reload or reopen to apply downloads. Removing guest data removes downloaded copies and saved settings.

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
python "$root/ios/test_downloads.py"
python "$root/ios/test_companion.py"
```

The tests simulate native bridge responses. Verify networking, portrait persistence, Vision, Photos, clipboard access, haptics and guest storage on an iOS device separately.
