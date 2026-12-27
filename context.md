# Context

## Goal

"Where to eat?" is a web app that picks a place to eat for people who can't decide. You fill a glass ball with places, shake it, and it chooses one. It is designed for phones first.

## Stack

- HTML, CSS and JavaScript with no framework, dependencies or build step.
- Browser features: device motion, geolocation, Web Audio, vibration, Web Share and clipboard.
- Nearby food comes from OpenStreetMap data through two Overpass servers, with Photon as the fallback.
- Hosting: GitHub Pages, from the repo root, at <https://octagon2385.github.io/Personal-Project-1/>.

## Current status

In the code:

- English and Malay, with an EN/BM switch. The first visit follows the browser language.
- Add, skip, remove, undo and reset places.
- Pick by shaking the phone, tapping or dragging the ball, or pressing the button, then veto the result if you like.
- Search for food within 300 m, 500 m, 1 km or 1.5 km, filter by type, and add one or all. Places listed as closed are left out; places without listed hours stay.
- Share a list by link. The names travel after the `#`.
- Open the winner in Google Maps.
- Go back to the start page from the header, keeping the list.

The only automated tests cover the wording and the opening hours reader. Next steps are not decided.

## Constraints

- The places list lasts through a page refresh only. Closing and reopening the site starts empty, on purpose.
- The language, sound and motion choices are kept between visits.
- Location is rounded to about 100 m before it is sent, and the app doesn't save it.
- The map servers are shared public services that can be slow or refuse requests.
