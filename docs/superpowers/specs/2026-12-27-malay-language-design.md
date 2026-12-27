# Malay language support and language switch

## Intent

Let people who are more comfortable in Malay use "Where to eat?". (Assumed reason, not contradicted when proposed.)

## Goals

- Every piece of app text is available in English and casual Malaysian Malay ("Nak makan mana?", not textbook phrasing): buttons, messages, errors, nearby search, privacy note, dates and screen-reader labels.
- An EN/BM switch on the start page and the list page. It changes all text at once, without reloading or losing the list.
- First visit: Malay if the phone or browser is set to Malay, otherwise English. A choice made with the switch is remembered.
- The "Fill with examples" button adds Malaysian dishes in Malay mode (Nasi lemak, Mee goreng, Roti canai and similar).

## Non-goals

- Translating place names, uncommon cuisine types from map data, or the Home Screen name and manifest.
- Languages other than English and Malay.
- Putting the language in shared links.

## Anti-goals

- Switching language must not lose or change the list, the result or saved settings.
- No second copy of the page that every later change has to repeat.

## Constraints

- Plain HTML, CSS and JavaScript. No library or build step.
- Storage keys keep the `where-to-eat-spinner:` prefix; storage calls are guarded.
- Place names go on the page with `textContent` only.
- Food types stay in English in saved data (they also choose the emoji) and are translated only for display.

## Approaches

1. **One strings file holding both languages, applied to the page at run time (chosen).** One page to maintain; text built in code needs small functions for counts and names.
2. A separate Malay copy of the page. Simple to start, but every future change is made twice and switching means reloading.
3. A translation library. Handles plurals for many languages, but adds a dependency the project avoids, for only two languages.

## Left to the builder

File layout, how page text is marked for translation, the exact look of the switch, and the Malay wording.
