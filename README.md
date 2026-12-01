# Preset Maker

A PvME web app for building, editing, and sharing RuneScape 3 presets.

🌐 https://pvme.github.io/preset-maker/

The React frontend lives at the repository root; the Firebase API lives in `backend/`. Preset JSON, the embed renderer and embed Pages publication remain in the separate [storage repository](https://github.com/pvme/preset-maker-storage).

Emojis are pulled from https://github.com/pvme/pvme-settings/blob/master/emojis/emojis_v2.json

---

## Overview

* Build full presets (inventory, equipment, relics, familiar, etc.)
* Drag & drop items between slots
* Add notes (per-slot and overall)
* Search items via emoji + fuzzy search
* Export as image or JSON
* Share via cloud links

---

## Storage Modes

**Local**

* Stored in browser
* Fully editable

**Cloud**

* Stored remotely
* Read-only for most users
* Duplicate to edit or ask PvME Editing Staff

---

## Tech Stack

React • TypeScript • Vite • MUI • Redux Toolkit
React DnD • Firebase • react-contenteditable

---

## Getting Started

Install:
`npm install`

Run locally:
`npm run dev`

Run against production backend:
`npm run dev:prod`

Build:
`npm run build`

Deploy:
`npm run deploy`

## Backend

The API was imported from [preset-maker-api](https://github.com/pvme/preset-maker-api) with its full `master` history. The original repository is retained. Keep the import merge when merging this change; squashing or rebasing it would lose the imported history from the destination branch.

Install the backend separately with `npm --prefix backend/functions ci`. Its existing runtime is Node.js 20; consolidation does not change runtime, function names, Firebase project aliases, authentication or publication behavior. Backend dependencies stay outside the frontend bundle.

Run frontend checks with `npm test`, backend checks with `npm run test:backend`, and the production build checks with `npm run build` followed by `npm run test:build`. Backend tests use fixtures and stubbed requests, without cloud credentials or external writes.

See [backend/README.md](backend/README.md) for the existing emulator and deployment commands. Run those commands from `backend/`, with an explicit project for any future deployment. The emulator currently still uses GitHub-backed preset storage and is **not an isolated offline environment**; do not supply production credentials for local development.

Credential-free, one-command startup for the complete application, publisher selection and GCP publishing are a separate stage. Until then, `npm run dev` starts only the frontend; its API targets depend on local Vite environment settings.

## Inventory layout

Use **Inventory layout** in the top toolbar, between **Recent Presets** and **Menu**, to switch between **7 columns × 4 rows** and **4 columns × 7 rows**. The 4-column view places worn equipment alongside the inventory, with relics, familiar, ammo/spells and aspect underneath. Both views use PvME artwork. Copy image and Download image export the selected arrangement at double resolution, without the layout control or selection highlights.

The choice is remembered in this browser and is available for read-only presets too. It is a view preference: switching keeps all items, slot order and notes intact and does not alter saved presets, JSON backups or cloud embed links. On small screens the editor always uses the 4-column portrait view, with inventory and equipment stacked vertically. New browsers start with 7 columns on desktop and 4 columns on small screens.

## Import Image

Open **Menu → Import Image** in an editable preset. Choose or paste a screenshot. The importer locates inventory and equipment slots automatically and draws their outlines. It supports 4-column and 7-column inventories, worn-equipment layouts and compact equipment grids. Choose **Manual** to place the inventory first, change its columns, rows and gap, then place the equipment independently. Equipment supports worn positions or a configurable grid; drag the labelled slot boxes to rearrange individual slots. Uncheck either **Include** box to skip that panel. Click **Find items**, review the suggestions, then **Apply items** and save the preset.

Clearly empty slots are recognised automatically. Uncertain matches appear first and default to **Keep current**. Use **Search** to correct an item by name or alias, or choose **Empty slot** to clear it. Importing updates inventory and equipment; preset notes, relics, familiar, spells and aspect stay as they are. Cloud presets follow the existing editing permissions.

Matching runs in the browser against bundled 24×24 colour fingerprints from the PvME emoji catalogue. Icon proportions are preserved and stack numbers are excluded when comparing stack variants of the same item. Matching does not upload screenshots. Identical icons, doses and colour variants may need manual correction. Known duplicate artwork is consolidated using `utility/recognition-aliases.json` when building the templates.

Run the importer checks with `npm test`. Maintainers can regenerate the bundled templates from the current catalogue with `npm run recognition:build`. Downloaded icons are cached in `.cache/recognition/`; the generated PNG and JSON in `src/assets/recognition/` should be committed together. Normal builds use the bundled files and do not download the catalogue icons.

