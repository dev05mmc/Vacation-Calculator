# Military Service & Days Off Planner

A small static planner for Egyptian military service cycles. It calculates service days, days off, countdowns, a next-days-off timeline, and a calendar with personal notes. No build step and no backend.

## Features

- Supports the 21+7, 14+7, 7+7, and 13+8 service/days-off cycles, including the February 2027 7/7 exception.
- Days-off countdown, upcoming days-off timeline with three checkpoints, and dynamic days-left text.
- Calendar of service and days-off days, with day details and notes.
- Saved plans stored in `localStorage`.
- Egyptian Arabic and English UI, light/dark theme, movable days-off notifier, and encouragement toast.
- Automatic compact timeline on phones.

## Run locally

Open `index.html` directly in a browser (the scripts are plain deferred files, so `file://` works), or serve the folder over HTTP:

```sh
npm install
npm start
```

Then open http://127.0.0.1:8080. Set the `PORT` environment variable to use a different port.

## Tests

```sh
npm install
npm test
```

- `planner.test.js` covers schedule/date logic and rendering helpers with Node's built-in test runner.
- `planner.dom.test.js` loads the real `index.html` in jsdom and tests UI interactions: language, theme, the days-off notifier, timeline checkpoints, and phone compact mode.

Dev tooling requires Node.js 20.19+ (or 22.13+ / 24+).

## Project structure

```text
index.html          Markup and deferred script order
planner.css         All styles
js/
  config.js         Shared constants and storage keys
  dates.js          Cairo time-zone and date helpers
  translations.js   English and Egyptian Arabic copy
  i18n.js           Language state and t() helper
  schedule.js       Service/days-off cycles and timeline checkpoints
  timeline.js       Timeline rendering and checkpoint state
  calendar.js       Calendar day details and notes
  saved-plans.js    Saved plan validation and UI
  encouragement.js  Encouragement toast
  notifier.js       Movable days-off countdown widget
  controls.js       Theme and language controls
  app.js            Form wiring, calculations, and countdowns
scripts/serve.js    Zero-dependency local static server
*.test.js           Unit and DOM tests
```

Modules are classic IIFEs sharing `window.Planner`; there is no bundler.

## Deploy

The site is fully static, so any static host works. For GitHub Pages, push the repository and set **Settings → Pages → Source** to **Deploy from a branch**, branch `main`, folder `/ (root)`. No build command or output directory is needed, and `node_modules/`, `package.json`, `scripts/`, and the tests are not required at runtime.

## Data stored in the browser

Everything stays local in `localStorage` under `vac-planner-*` keys: form settings, theme, language, saved plans, timeline checkpoints, and calendar notes. Nothing is sent to a server.
