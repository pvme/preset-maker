# PvME Preset Server — Firebase Functions (V2)

This backend now lives in `preset-maker/backend/`, imported with the original API repository's history. Run the commands below from this directory unless they explicitly enter `functions/`. The original API repository remains available; preset data and static embed publication remain in `pvme/preset-maker-storage`.

For offline unit tests, run `npm --prefix functions test` (or `npm run test:backend` from the frontend root). The existing emulator setup is not isolated: preset reads/writes still target the configured GitHub repository, and authentication includes production endpoints. Do not copy production credentials into this checkout. Complete credential-free local startup is deferred to the publishing stage.

This project provides a set of Firebase Cloud Functions used by the PvME Preset Maker to **store**, **retrieve**, **render**, and **embed** RuneScape 3 presets.  
Preset JSON files are stored in a GitHub repository, and preset images are rendered using `node-canvas` and stored in Google Cloud Storage.

---

# 1. Overview of Responsibilities

| Function | Responsibility |
|---------|----------------|
| **uploadPresetV2** | Validates CORS, saves/upserts preset JSON to GitHub, updates `preset-index.json`, returns ID + image URL |
| **getPresetV2** | Validates CORS, fetches preset JSON from GitHub, returns full preset |
| **presetEmbedV2** | Generates Open Graph (OG) preview HTML and redirects to the front end |
| **renderPresetImageV2** | Force-renders a new PNG to GCS; returns its URL |
| **onPresetWrite** | GitHub webhook — auto‑renders/deletes images on repo updates |

---

# 2. Project Structure

```
functions/
├── handlers/
│   ├── uploadPreset.js
│   ├── getPreset.js
│   ├── presetEmbed.js
│   ├── renderPresetImage.js
│   └── onPresetWrite.js
├── lib/
│   ├── github.js
│   ├── getImageUrl.js
│   ├── render.js
│   ├── secrets.js
│   └── …
├── assets/        # Fonts & item images used for rendering
├── data/          # Metadata: item lists, sorted items, etc.
├── config.js      # Shared config: bucket, URLs, repo info
├── index.js       # Exported Firebase functions
└── package.json
```

---

# 3. Cloud Function Endpoints (2nd Gen)

## **Endpoint Format**

2nd‑gen Firebase Functions deploy as Cloud Run services using the URL format:

```
https://<function-name>-<auto-id>-<region>.a.run.app
```

These URLs are visible in:  
**Firebase Console → Cloud Functions → Trigger URL**

---

## **Current Deployment (for reference only)**

```
uploadPresetV2        → https://uploadpresetv2-bi6xdqcqpq-uc.a.run.app
getPresetV2           → https://getpresetv2-bi6xdqcqpq-uc.a.run.app
presetEmbedV2         → https://presetembedv2-bi6xdqcqpq-uc.a.run.app
renderPresetImageV2   → https://renderpresetimagev2-bi6xdqcqpq-uc.a.run.app
onPresetWrite         → https://onpresetwrite-bi6xdqcqpq-uc.a.run.app
```

These may change after redeployment.

---

# 4. Function Details (Accurate to Latest Code)

---

## **uploadPresetV2**

### Description
Uploads or updates a preset JSON file in GitHub and updates the `preset-index.json`.  
CORS‑protected.

### Behaviour
- Validates origin:
  - `https://pvme.io`
  - `https://rsnx222.github.io`
  - `http://localhost:3000` (requires matching `X-Dev-Secret`)
- Parses the JSON body.
- Normalises ID via `ensurePresetId`.
- Writes to:  
  `presets/<id>.json`
- Updates:  
  `presets/preset-index.json`
- Returns JSON containing:
  ```
  { id: "<id>", imageUrl: "<gcs-png-url>" }
  ```

---

## **getPresetV2**

### Description
Fetches and returns preset JSON directly from GitHub.

### Behaviour
- Same CORS rules as uploadPresetV2.
- Reads `presets/<id>.json` from GitHub.
- Returns the full preset object, including `presetId`.

---

## **presetEmbedV2**

### Description
Generates an HTML page with Open Graph metadata for Discord, Slack, Twitter, etc., and then redirects to the front end.

### Behaviour
- Loads preset JSON.
- Resolves image URL via `getImageUrl`.
- Builds an HTML document with:
  - `og:title`
  - `og:description`
  - `og:image`
  - Twitter card metadata
- Redirects to:
  - **DEV:** `DEV_CLIENT_URL/#/<id>`
  - **PROD:** `WEB_CLIENT_URL/#/<id>`

---

## **renderPresetImageV2**

### Description
Force‑renders a PNG for the preset and uploads it to GCS.

### Behaviour
- Loads preset JSON from GitHub.
- Calls `renderAndSaveImage(id, debug)` to generate a fresh image.
- Uploads to:  
  `gs://<bucket>/images/<id>.png`
- Returns:
  ```
  { imageUrl: "<gcs-png-url>" }
  ```

---

## **onPresetWrite**

### Description
A GitHub webhook handler that auto‑renders or deletes images when preset JSON files change in the repository.

### Behaviour
For each commit in a push:

#### Added or modified (`presets/*.json`)
- Extracts ID
- Calls `renderAndSaveImage` to generate a new PNG

#### Deleted (`presets/*.json`)
- Deletes `images/<id>.png` from GCS

Signature verification is disabled in development for easier local testing.

---

# 5. Local Development

### Prerequisites
- Node **20** (required by `package.json`)
- Firebase CLI
- Java 11+
- `.env.development` or `.env` containing:
  - `GITHUB_TOKEN`
  - `GITHUB_OWNER`
  - `GITHUB_REPO`
  - `GITHUB_BRANCH`
  - `VITE-DEV-SECRET`

### Start emulators
```
cd functions
npm install
npm run dev
```

### Emulator URLs
2nd‑gen emulator URLs vary; check emulator logs for the active hostnames.

---

# 6. Deployment

2nd‑gen functions will redeploy with new Cloud Run URLs.  
Check the Firebase console for the latest endpoints.

Deploy specific Cloud Functions:

```
# Deploy one function
firebase deploy --project prod --only functions:uploadPresetV2

# Deploy selected functions
firebase deploy --project prod --only functions:uploadPresetV2,functions:getPresetV2

# Deploy all functions
firebase deploy --project prod --only functions
```


---

# 7. Summary Table

| Function               | Type     | CORS | Reads GitHub | Writes GitHub | Renders Image | Writes GCS | Purpose |
|------------------------|----------|------|--------------|---------------|----------------|------------|---------|
| **uploadPresetV2**     | HTTP     | ✔    | ✔            | ✔             | —              | —          | Save/update preset |
| **getPresetV2**        | HTTP     | ✔    | ✔            | —             | —              | —          | Retrieve preset |
| **presetEmbedV2**      | HTTP     | Public | ✔         | —             | —              | —          | OG tags + redirect |
| **renderPresetImageV2**| HTTP     | Public | ✔         | —             | ✔              | ✔          | Force-refresh image |
| **onPresetWrite**      | Webhook  | GitHub | Indirect   | —             | ✔              | ✔          | Auto-render/delete images |
