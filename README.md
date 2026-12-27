# Where to eat?

**Live site:** <https://octagon2385.github.io/Personal-Project-1/>

A web app for people who can't decide where to eat. Fill a glass ball with places, shake it, and it picks one. It is designed for phones first.

## What it does

- Use it in English or Malay, with the EN/BM switch.
- Add your own places, or search for food within 300 m, 500 m, 1 km or 1.5 km. Places whose listed hours say they are closed are left out.
- Pick by shaking your phone, tapping or dragging the ball, or pressing the button.
- Turn down a result and pick again.
- Open the chosen place in Google Maps.
- Share your list with a link.

Your list survives a page refresh, but closing the site clears it.

## Location and privacy

The nearby search asks for your location only when you use it. Your location is rounded to about 100 m, then sent to up to three public OpenStreetMap search servers. The app doesn't save it.

Place data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Setup

Nothing to install. It is plain HTML, CSS and JavaScript.

## Test

```
node --test tests/i18n.test.js tests/hours.test.js
```

## Run

Serve the folder:

```
python -m http.server 8000
```

Then open <http://localhost:8000>. To try shaking on a phone, use the live site, because phones only allow it over HTTPS.
