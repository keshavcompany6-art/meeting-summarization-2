# MEETMIND AI — IGNITE 2026

AI-powered meeting transcription, bilingual English/Telugu structured summarization, and intelligent task management built with React, TypeScript, Tailwind CSS, Express, and the official `@google/genai` SDK.

## Key Features

- **Audio Transcription (`gemini-3.5-transcribe`)**: Supports MP3, WAV, M4A, WebM, OGG, AAC, and FLAC up to 20 MB in server memory only, using a dedicated `v1beta` `GoogleGenAI` client (`audioAi.interactions.create`) with `store: false`.
- **Manual Transcript & Sample Demos**: Paste/edit transcripts directly or test with clearly labeled English and Telugu-English sample meetings.
- **Structured Meeting Analysis (`gemini-helium`)**: Generates a 5-line executive summary, discussion points, finalized decisions vs. tentative suggestions, announcements, follow-up requirements, speaker labels, important dates, unresolved questions, and evidence-backed action items via validated JSON Schema output.
- **Intelligent Task Management**: List and Kanban views, create/edit/delete, AI task confirmation/rejection, priority/assignee/meeting/status/overdue filters, and supporting transcript sentences.
- **Dashboard Analytics**: Live KPIs, completion percentage, weekly activity chart, task status breakdown, recent meetings, and upcoming/overdue deadlines computed strictly from saved records.
- **AI Intelligence Tools**: Natural-language meeting search with citations, two-meeting comparison, follow-up message drafter (Email / WhatsApp / Slack), and cross-meeting recurring theme insights.
- **Exports**: Readable meeting report PDFs and task register PDFs (`jsPDF` + `jspdf-autotable`), formula-safe CSV exports with UTF-8 BOM, and JSON workspace backups.
- **Notifications & Privacy**: Configurable in-app reminders (email/push are not configured), mandatory recording consent check, transparent memory-only audio policy, and full deletion controls.

## Architecture & Storage Mode

- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 + Recharts (`src/`)
- **Backend**: Node.js + Express (`server.ts`) with Vite middleware in development, per-IP rate limiting, strict MIME/size validation, and server-side Gemini calls (`store: false`).
- **Storage**: Because Firebase setup was declined for this workspace, the app currently runs in **Local Mode** using browser `localStorage` so saved meetings, reports, tasks, and preferences persist across page refreshes without pretending cloud sync is active.

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (`.env` locally, or **Settings > Secrets** in AI Studio):
   ```env
   GEMINI_API_KEY="your-gemini-api-key"
   PORT=3000
   ```
3. Run development server:
   ```bash
   npm run dev
   ```
4. Type-check, build, and run production server:
   ```bash
   npm run lint
   npm run build
   npm start
   ```

## Note on Transcription API Compatibility

In `@google/genai` SDK v2.4+ / v3.x, `gemini-3.5-transcribe` is invoked via `interactions.create()` on a dedicated client initialized with `apiVersion: "v1beta"`. Using the default `v1` endpoint causes a `404` error. All API calls in `server.ts` run strictly server-side with `store: false` and never expose `GEMINI_API_KEY` to the browser.

## Enabling Firebase Later (Optional)

If you decide to enable Google Sign-In and Cloud Firestore persistence later, accept the Firebase setup prompt in Google AI Studio or configure your own Firebase web credentials, add Firestore security rules scoping every document to `request.auth.uid`, and swap `src/lib/storage.ts` for authenticated Firestore reads/writes.

## Privacy Notes

- Audio uploads are held in server memory only (`multer.memoryStorage()`) and are never saved to disk or browser storage.
- Upload buffers are zeroed and dereferenced in a `finally` block after transcription, though the app explicitly notes that OS/runtime-level memory erasure cannot be forensically verified.
- Private transcript content and audio bytes are never logged on the server.
- Note for Telugu PDF export: Standard `jsPDF` Helvetica fonts may substitute complex Telugu script glyphs; use the web report view or UTF-8 CSV export for exact Telugu rendering.

## Deployment

Build and start on Cloud Run (or via AI Studio publishing):
- Build command: `npm run build`
- Start command: `npm start`
- Required secret: `GEMINI_API_KEY`
