# Malay Language Support Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "Where to eat?" works in English and Malay, with an EN/BM switch.

**Architecture:** A new `i18n.js` holds both languages and the pure lookup functions. `index.html` marks static text with data attributes. `app.js` asks for every other string by key, keeps keys and values (not finished sentences) for anything on screen, and redraws it when the language changes.

**Tech Stack:** Plain HTML, CSS, JavaScript. Tests use Node's built-in `node:test` (no install).

**Spec:** `docs/superpowers/specs/2026-12-27-malay-language-design.md`

## Global Constraints

- No library, build step or `package.json`.
- Language codes are `en` and `ms`; the switch reads `EN` and `BM`.
- Malay is casual Malaysian Malay.
- Storage key: `where-to-eat-spinner:lang` in `localStorage`, guarded with `try`/`catch`.
- Place names go on the page with `textContent` only.
- Saved `food` values stay English.
- Switching language never calls `render()`, saves places or closes the result.
- Manifest, Home Screen name, meta description and `<noscript>` stay English.

## Review Focus

- Language switched while a result is showing: the same winner stays, its labels and date change.
- Language switched while the Undo message is up: the message changes and Undo still works.
- Storage blocked: the switch still works, and the storage warning is in the chosen language.
- Saved language is junk (`"fr"`): falls back to the browser language.
- 320 px wide in Malay: title, toolbar and buttons do not overflow.

---

### Task 1: Strings and lookup (`i18n.js`)

**Files:**
- Create: `i18n.js`, `tests/i18n.test.js`

**Interfaces:**
- Produces `window.I18n` (and `module.exports`) with:
  - `STRINGS: { en: Object, ms: Object }`; each value is a string or `(params) => string`
  - `pickLang(saved: string|null, languages: string[]): 'en'|'ms'`
  - `translate(lang, key: string, params?: Object): string`
  - `foodLabel(lang, food: string): string`
  - `EXAMPLES: { en: string[], ms: string[] }`

**Keys.** English is the current wording in `index.html` and `app.js`, unchanged.

| Group | Keys (params) |
|---|---|
| Start | `pageTitle`, `startTitle1`, `startTitle2`, `startText`, `startReady(count)`, `start`, `language` |
| Header | `title`, `sound`, `soundOn`, `soundOff`, `shareList`, `copied` |
| Ball | `shake`, `shaking`, `shakeAgain`, `hintHold`, `hintShakePhone`, `hintTapOnce`, `hintTapDrag`, `hintSwitchOn`, `hintOneMore`, `hintAddTwo` |
| Result | `goingTo`, `lastOne`, `notThat`, `directions`, `findOnMap` |
| List | `yourPlaces`, `countOn(on,total)`, `reset`, `resetList`, `addThem`, `noThanks`, `addPlace`, `add`, `findNear`, `examples`, `allOn`, `removePlace(name)`, `sharedList(names,more)` |
| Messages | `storageBlocked`, `back(name)`, `skipping(name)`, `removed(name)`, `removedAll(count)`, `listBack`, `putBack(name)`, `addedExamples`, `everythingBack`, `addedCount(count)`, `addedNear(count)`, `typeName`, `alreadyOn(name)`, `added(name)`, `linkCopied`, `copyPrompt`, `nothingNew`, `undo` |
| Nearby | `foodNear`, `close`, `howFar`, `useLocation`, `tryAgain`, `filterFood`, `all`, `allAdded`, `addAll(count)`, `addOthers(count)`, `finePrint`, `finePrintData` |
| Search | `noGeolocation`, `blocked`, `noFix`, `findingYou`, `looking(near)`, `found(count,closest,near)`, `noneFound(near)`, `mapDown(reasons)`, `resting`, `noConnection`, `tooSlow`, `overloaded`, `unreadable`, `httpError(status)` |

`mapDown` takes `reasons: Array<{server?: string, key: string, status?: number}>` and formats each in the chosen language, joined with `, `.

Malay wording already agreed: `title` = "Nak makan mana?", `startTitle1` = "Lapar?", `startTitle2` = "Goncang je.". Malay examples: `['Nasi lemak', 'Mee goreng', 'Roti canai', 'Nasi ayam', 'Char kuey teow', 'Satay']`.

`foodLabel` translates for `ms` (case-insensitive) the five kinds (`Restaurant`, `Café`, `Fast food`, `Food court`, `Ice cream`), `Food`, and common cuisines (`Chinese`, `Malaysian`, `Malay`, `Indian`, `Japanese`, `Korean`, `Thai`, `Western`, `Indonesian`, `Arab`, `Seafood`, `Chicken`, `Noodle`, `Coffee shop`, `Asian`, `Breakfast`, `Dessert`, `Vegetarian`). Anything else, and everything in `en`, comes back unchanged.

- [ ] **Step 1: Write `tests/i18n.test.js`**

```js
test('pickLang prefers a saved choice', () => {
  assert.equal(pickLang('en', ['ms-MY']), 'en');
  assert.equal(pickLang('ms', ['en-US']), 'ms');
});
test('pickLang follows the first browser language', () => {
  assert.equal(pickLang(null, ['ms-MY', 'en']), 'ms');
  assert.equal(pickLang(null, ['en-GB', 'ms']), 'en');
  assert.equal(pickLang('fr', ['ms']), 'ms');
  assert.equal(pickLang(null, []), 'en');
});
test('both languages have the same keys', () => {
  assert.deepEqual(Object.keys(STRINGS.ms).sort(), Object.keys(STRINGS.en).sort());
});
test('counts and names are filled in', () => {
  assert.equal(translate('en', 'addedCount', { count: 1 }), 'Added 1 place.');
  assert.equal(translate('en', 'addedCount', { count: 2 }), 'Added 2 places.');
  assert.match(translate('ms', 'added', { name: 'Kopitiam' }), /Kopitiam/);
});
test('search failures list their reasons', () => {
  const text = translate('en', 'mapDown', { reasons: [{ server: 'photon', key: 'httpError', status: 500 }, { key: 'tooSlow' }] });
  assert.match(text, /\(photon: error 500, too slow\)/);
});
test('food labels', () => {
  assert.equal(foodLabel('ms', 'Chinese'), 'Cina');
  assert.equal(foodLabel('en', 'Chinese'), 'Chinese');
  assert.equal(foodLabel('ms', 'Peruvian'), 'Peruvian');
});
```

- [ ] **Step 2:** Run `node --test tests/`. Expected: FAIL, cannot find `../i18n.js`.
- [ ] **Step 3:** Write `i18n.js` to the interface above.
- [ ] **Step 4:** Run `node --test tests/`. Expected: all pass.
- [ ] **Step 5:** Commit `i18n.js` and the test: "Add English and Malay strings".

### Task 2: Switch and wiring

**Files:**
- Modify: `index.html`, `app.js`, `style.css`, `tests/i18n.test.js`

**Interfaces:**
- Consumes: `window.I18n` from Task 1. Load `i18n.js` before `app.js`.
- Produces in `index.html`: `data-i18n="key"` (sets `textContent`), `data-i18n-label="key"` (sets `aria-label`), and two `<div class="lang glass" role="group">` switches, each with `<button type="button" data-lang="en">EN</button>` and `data-lang="ms">BM` using `aria-pressed`. One sits top right of the start page, one first in `.toolbar`.
- Produces in `app.js`: `t(key, params)`, `applyLanguage()`, `say(key, params = {}, undoable = false)` (`key` of `''` hides the message).

- [ ] **Step 1: Add the coverage test**

```js
test('every key the page and app use exists', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const used = [
    ...html.matchAll(/data-i18n(?:-label)?="(\w+)"/g),
    ...app.matchAll(/\b(?:t|say)\('(\w+)'/g),
  ].map((m) => m[1]);
  assert.ok(used.length > 40);
  assert.deepEqual(used.filter((key) => !(key in STRINGS.en)), []);
});
```

- [ ] **Step 2:** Run `node --test tests/`. Expected: FAIL on the count.
- [ ] **Step 3: Mark up `index.html`.** Wrap text that shares an element with an icon, link or `<br>` in its own `<span>`.
- [ ] **Step 4: Wire `app.js`.**
  - Read the language with `I18n.pickLang(saved, navigator.languages)`; save it only when a switch button is pressed.
  - `applyLanguage()` sets `html[lang]`, `document.title`, marked elements and `aria-pressed`, then redraws: hint, count, shake label, sound and share labels, row remove labels, start text, shared-list text, visible message, result ticket, search status, add-all button.
  - Keep state, not sentences: the current message `{key, params, undoable}`, the result `{name, leadKey, when}`, the search status `{key, params}`. Redrawing the ticket must not rebuild `#winner` or scroll.
  - Search errors carry `{key, params}` in place of English messages. An error without a key shows its own message.
  - Changing the "Try again" button means changing its `data-i18n` to `tryAgain`.
  - Food shows through `I18n.foodLabel` in chips, nearby rows and the ticket; filtering and `treatFor` keep the raw value.
  - Dates use `'ms-MY'` in Malay and the browser default in English.
  - Redrawing the message on a switch does not restart its timer.
- [ ] **Step 5: Style the switch** to match the toolbar in light and dark mode, with 46 px touch targets.
- [ ] **Step 6:** Run `node --test tests/`. Expected: all pass.
- [ ] **Step 7: Check in a browser** (Playwright, `python -m http.server 8000`), at 320 px and desktop width, light and dark:
  - switch on the start page, reload, the choice is kept
  - add examples in BM, pick, switch to EN: same winner, labels change
  - reset, switch, press Undo: list returns
  - open nearby search with location denied, in BM
  - set the saved language to `fr` and reload: browser language is used
  - block storage (make `setItem` throw), switch: works, warning follows the language
  - no horizontal overflow, no console errors
- [ ] **Step 8:** Commit: "Add Malay language and EN/BM switch".

### Task 3: Docs

**Files:**
- Modify: `README.md`, `context.md`, `memory.md`, `CLAUDE.md`

- [ ] **Step 1:** README: mention English and Malay. CLAUDE.md: add `i18n.js` to code layout, the `node --test tests/` command (replacing "there are no automated tests"), and the rule "Every new string goes in `i18n.js` in both languages". context.md: status and tests. memory.md: dated decision on the single strings file and English food values.
- [ ] **Step 2:** Commit: "Document Malay support", then `git pull --rebase` and `git push` (this updates the live site).
