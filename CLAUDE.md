# Project instructions

@context.md
@memory.md

## Commands

- Install: nothing to install. There is no build step and no dependencies.
- Run: `python -m http.server 8000`, then open <http://localhost:8000>.
- Test: `node --test tests/i18n.test.js tests/hours.test.js` covers the text and the opening hours reader only. Check changes by hand in a browser, at a narrow phone width, in light and dark mode, and with reduced motion on. Shaking needs a real phone over HTTPS.

## Code layout

- `index.html`: all the markup (start page, ball, list, "Food near you" dialog).
- `style.css`: all the styles.
- `app.js`: all the behaviour, in one strict-mode IIFE split by section comments.
- `hours.js`: reads opening hours from map data. Loads before `app.js`.
- `i18n.js`: all the wording, in English and Malay. Loads before `app.js`.
- `tests/`: Node tests for `i18n.js` and the text keys.
- `icons/` and `manifest.webmanifest`: the tab and Home Screen icons.

## Conventions

- Plain HTML, CSS and JavaScript. Don't add a framework, library or build step without asking.
- The site is served from the repo root for GitHub Pages, so keep `index.html` there and use relative paths.
- Storage keys start with `where-to-eat-spinner:`. Keep the prefix: github.io shares storage between a user's project sites, and renaming a key loses saved settings.
- Put place names on the page with `textContent`, never `innerHTML`. They come from users, shared links and map servers.
- Guard storage calls with `try`/`catch`, since browsers can block storage.
- Every new string goes in `i18n.js` in both languages. Mark text in `index.html` with `data-i18n`, and keep keys rather than finished sentences for anything that stays on screen.
- Skip animations when the user prefers reduced motion.
- The winner is picked at random with equal odds before the animation starts. Keep it that way.
- The map servers are free public ones. Keep the back-off, time limits and result caching.
- If you change what location data is sent or saved, update the fine print in `index.html`.

## Rules

- Keep code, dependencies and secrets inside this project folder.
- When a decision is made or a lesson learned, add it to `memory.md`.
- When the goal, stack or status changes, update `context.md`.
