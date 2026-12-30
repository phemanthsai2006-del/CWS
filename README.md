# CWS Bioacoustics — Full-Stack Platform

Full-stack bioacoustic wildlife species identification app built for **Centre for Wildlife Studies (Team Sparkshift, Atria Institute of Technology)**.

## Quick Start

```bash
npm install
npm run build
npm start
```

Open **http://127.0.0.1:4000** (serves both the built React frontend and the REST API on one port).

### Development Mode (Hot Reload)
Run backend and frontend in two terminals:
```bash
npm run server   # http://127.0.0.1:4000
npm run dev      # http://localhost:5173 (proxies /api -> 127.0.0.1:4000)
```

## Researcher Credentials
- **Email:** `phemanthsai2006@gmail.com`
- **Password:** `CwsHemanth@2026`

(You can also register new researcher accounts from the Sign In modal.)

## Reviewer Clip Viewer & Privacy
- Open the **Clip Viewer** tab in the sidebar (or click **Open Reviewer Clip Viewer** on the Home banner).
- Displays **only permitted sample inputs** (`CWS-CLIP-001` through `CWS-CLIP-006`, real 16 kHz PCM WAV clips in `server/samples/`).
- Keeps each **Clip ID** visible on screen while **strictly redacting** confidential recording locations (no GPS coordinates or sensitive site names).
- Includes real-time audio playback, scrubbing, volume mute, live playback cursor on the Mel-Spectrogram, and instant classification via the trained AI model.

## Trained Bioacoustic AI Module (`server/mlModel.js`)
- **Architecture:** 14-D Acoustic Feature Extractor (8 frequency bands + spectral centroid, bandwidth, 85% rolloff, ZCR, RMS, peak frequency) → Z-Score Scaler → L2-Regularized Softmax Multinomial Classifier (`cws-softmax-spectral-v3.0`).
- Inspect validation accuracy, macro F1, PR-AUC, per-class precision/recall/F1, learned feature weights, and retrain on demand in the **Analyse** tab (`GET /api/model`, `POST /api/model/train`).

## Developer API Keys (`/api/v1/*`)
Sign in → open **Settings** → **Developer API Keys** to generate scoped keys (`cws_field_*` or `cws_live_*`) with SHA-256 hashing, per-minute rate limiting, revoke/delete, live API tester, and audit log.
# CWS
# CWS
---

## Pull Request Update
- **Task:** `proj/TS3384` — Add clip playback and spectrogram viewing
- **Workflow:** Clip-review prototype using permitted sample inputs with anonymized clip identifiers (confidential recording locations hidden).
- **Status:** Submitted via Pull Request from `clip-review-workflow` to `main`.
