# Field Notes

A glove-friendly field notebook for trails, water, wildlife, weather, camp and gear notes. It installs as a PWA and keeps working offline.

## Screenshots

### Homepage
![Homepage](./assets/screenshots/homepage.png)

### Mobile view
![Mobile view](./assets/screenshots/mobile.png)

## Features

- Large touch targets and a glove mode that makes every control bigger
- Category, place, optional GPS coordinates and a 500 character note
- Optional voice dictation where the browser supports the Web Speech API
- Pin notes to the top, copy a note, delete with undo, search and filter by category
- Four sample notes on first run and a two step clear action with undo
- JSON export of the whole log
- Install prompt, offline status indicator and a service worker that caches the app shell
- High contrast palette, visible focus rings, reduced motion support and a skip link
- Responsive down to 390px

## Running it

Open `index.html` in a browser. There is no build step and no dependencies to install.

The service worker and install prompt need an HTTP server, for example:

```
python -m http.server 8000
```

Then open `http://localhost:8000`.

## Files

```
index.html
styles.css
script.js
manifest.webmanifest
sw.js
icon.svg
icon-192.png
icon-512.png
```

## Tech

Plain HTML, CSS and JavaScript, localStorage, a web app manifest and a cache-first service worker.

## Storage

Notes live under `fieldnotes:notes:v1` and the glove mode preference under `fieldnotes:glove:v1`.
