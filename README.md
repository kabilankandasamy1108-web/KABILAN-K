# RescueLens AI

**Turn aerial intelligence into life-saving action.**

RescueLens AI is an Agentic AI-Powered Flood Disaster Assessment & Response System built with **React + TypeScript + Vite + Tailwind CSS** on the frontend and **Python FastAPI** on the backend. It analyzes UAV/drone video, aerial images, before/after satellite baselines, and flight telemetry to detect stranded people, vehicles, buildings, road blockages, and flood zones, georeference them onto an operational disaster map, score risks transparently, and synthesize grounded emergency-response plans with Google Gemini AI under mandatory human-in-the-loop oversight.

---

## Architecture Diagram

```mermaid
flowchart LR
  Data["UAV / Satellite Data & Telemetry CSV"] --> Vision["Vision Agent (YOLO / Demo Inference)"]
  Vision --> Geo["Geo Agent (GPS Projection & Facilities)"]
  Geo --> Risk["Risk Agent (5-Factor Priority & Allocator)"]
  Risk --> Gemini["Gemini Response Agent (Grounded JSON Plan)"]
  Gemini --> Dashboard["Emergency Operations Dashboard (Human Approval)"]
```

---

## Key Features

- **Zero-Key Demo Mode**: Launches immediately with a preloaded flood disaster scenario (`Sector 4 Delta Flood — Emergency Assessment`), deterministic object detections (`Demo inference` badge), OpenStreetMap/Leaflet map, before/after damage comparison, priority queue, resource allocator, and mock Gemini rescue plan.
- **Dual Map Engine**: Uses **Google Maps JavaScript API** when `VITE_GOOGLE_MAPS_API_KEY` is provided, and seamlessly falls back to **OpenStreetMap / Leaflet** when no key is configured.
- **Four Modular Logical Agents**:
  1. **Vision Agent (`vision_service.py`)**: YOLO-compatible detection pipeline with deterministic demo fallback and `1/10` frame sampling.
  2. **Geo Agent (`georeference_service.py`)**: Projects pixel bounding boxes `[x1, y1, x2, y2]` using UAV GPS, altitude, yaw, pitch, and FOV metadata; validates missing GPS safely; links nearest hospitals, shelters, and blocked roads.
  3. **Risk Agent (`risk_service.py`)**: Computes an explainable `0–100` priority score (`people_impact + flood_damage_severity + accessibility_risk + confidence_factor + facility_distance_risk`) and allocates rescue boats, ambulances, medical teams, and responders.
  4. **Gemini Response Agent (`gemini_service.py`)**: Server-side Google Gemini integration that consumes only validated structured facts, enforces strict schema + `evidence_ids` grounding (rejecting ungrounded claims), and falls back cleanly to a clearly labeled mock plan when unavailable.
- **Human Verification & Privacy**: Supports `verified`, `needs_review`, `rejected`, and `unverified` states, mandatory operator approval before finalizing plans, and a **Public View** mode that blurs person regions in frame previews and redacts sensitive notes in exports.
- **Multi-Temporal Damage Comparison**: Draggable split-slider and side-by-side comparison highlighting newly inundated zones, roof damage, and submerged roads.
- **Exports**: One-click **GeoJSON** (`RFC 7946`), **CSV** (with formula-injection protection), and **Printable HTML/PDF-friendly Incident Report**.

---

## Setup Instructions

### 1. Prerequisites
- **Python 3.11+** (`python`, `pip`)
- **Node.js 20+** (`node`, `npm`)

### 2. Environment Variables
Copy `.env.example` to `.env` in the repository root and update only if you want live Google Gemini AI or Google Maps:

```bash
cp .env.example .env
```

| Variable | Purpose | Required for Demo? |
| --- | --- | --- |
| `GEMINI_API_KEY` | Server-side Google Gemini API key | No (uses mock rescue plan) |
| `GEMINI_MODEL` | Gemini model ID (default `gemini-2.5-flash`) | No |
| `GOOGLE_MAPS_API_KEY` | Server flag indicating Maps config | No |
| `VITE_GOOGLE_MAPS_API_KEY` | Frontend Google Maps JS API key | No (uses Leaflet/OSM fallback) |
| `RESCUELENS_DEMO_MODE` | Enables preloaded flood scenario (`true`) | Yes (`true` default) |
| `RESCUELENS_ALLOWED_ORIGINS` | Comma-separated CORS origins | Yes (defaults to localhost:5173) |
| `MAX_UPLOAD_MB` | Upload file size ceiling (default `50`) | No |
| `FRAME_SAMPLE_STRIDE` | UAV video sampling stride (default `10`) | No |
| `STORAGE_PROVIDER` | Storage backend (`local_json` default) | No |

### 3. Build Frontend & Run the Merged Single Website (FastAPI + React)

Build the frontend bundle once and let FastAPI serve both `/api/*` and the React application from a single URL (`http://127.0.0.1:8000`):

```bash
cd frontend
npm install
npm run build

cd ../backend
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000` and click **Launch Demo Mission**.

### 4. Optional: Separate Frontend Dev Mode (Hot Reload)

If actively editing frontend components, run Vite dev server alongside FastAPI (`vite.config.ts` proxies `/api` to `http://127.0.0.1:8000`):

```bash
cd frontend
npm run dev
```

---

## Google Gemini & Google Maps Integration

1. **Google Gemini AI**: Add a valid `GEMINI_API_KEY` to `.env` on the backend server. `GeminiService` uses the `google-genai` SDK strictly server-side, feeds only validated detection/facility/road facts, and verifies that every `evidence_ids` citation exists before returning the structured plan.
2. **Google Maps**: Set `VITE_GOOGLE_MAPS_API_KEY` in `.env` (or `frontend/.env.local`). If omitted or invalid, `MissionMap.tsx` automatically renders the OpenStreetMap/Leaflet operational map.

---

## API Routes

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check |
| `GET` | `/api/config/public` | Non-secret runtime configuration & active modes |
| `GET` | `/api/missions/demo` | Load preloaded flood disaster demo mission |
| `GET` | `/api/missions/{mission_id}` | Fetch mission state |
| `POST` | `/api/missions/upload` | Validate & analyze UAV media, optional before-image & telemetry CSV |
| `PATCH` | `/api/missions/{mission_id}/detections/{detection_id}/verify` | Update human verification status & operator note |
| `POST` | `/api/missions/{mission_id}/agents/plan` | Run Gemini Response Agent or record operator approval |
| `POST` | `/api/resources/allocate` | Compute evidence-backed zone resource allocation |
| `GET` | `/api/comparison/{mission_id}` | Retrieve before/after multi-temporal comparison metrics |
| `GET` | `/api/export/{mission_id}/geojson` | Download GeoJSON `FeatureCollection` (`?public_view=true\|false`) |
| `GET` | `/api/export/{mission_id}/csv` | Download sanitized CSV (`?public_view=true\|false`) |
| `GET` | `/api/export/{mission_id}/report` | Printable HTML/PDF-friendly incident report |
| `GET` | `/api/evaluation/status` | Runtime security, efficiency, and inference configuration status |

---

## Test Commands

### Backend (`pytest`)
```bash
cd backend
pytest
```

### Frontend (`Vitest + React Testing Library`)
```bash
cd frontend
npm test
```

---

## Security, Accessibility & Efficiency Decisions

### Security
- **Server-Side Keys Only**: `GEMINI_API_KEY` is never shipped to the browser; `.env.example` contains placeholders only.
- **Strict Upload Validation**: `upload_service.py` rejects path traversal (`..`, `/`, `\`), unexpected characters, disallowed extensions/MIME types, empty files, and oversized payloads.
- **Type-Safe Contracts & Sanitization**: Pydantic v2 models validate all backend payloads; user notes are sanitized (`<`, `>`, control chars stripped), HTML reports escape all dynamic fields, and CSV exports guard against formula injection (`=`, `+`, `-`, `@`).
- **Restricted CORS & Safe Errors**: CORS origins are explicitly listed (`RESCUELENS_ALLOWED_ORIGINS`), security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) are attached, and the global exception handler suppresses stack traces and secrets.

### Accessibility
- Semantic HTML landmarks (`header`, `nav`, `main`, `aside`, `section`), skip-to-content link, and full keyboard operability with visible `:focus-visible` outlines.
- Every severity and verification badge pairs colour with icons and explicit text labels (`CRITICAL`, `HIGH PRIORITY`, `WARNING`, `LOW / SAFE`).
- Includes an **Accessible List** table alternative alongside the visual map, ARIA labels on controls/sliders, and full support for `prefers-reduced-motion` plus an in-app Reduced Motion toggle.

### Processing Strategy & Efficiency
- **Frame Sampling**: Video streams are sampled every 10th frame (`FRAME_SAMPLE_STRIDE=10`) rather than running per-frame inference or per-frame LLM calls.
- **Single-Call Grounded Synthesis**: Gemini is invoked at most **once per mission** over aggregated, validated detection facts.
- **Content-Hash Caching**: `AgentPipeline` caches processed mission outputs by SHA-256 content hash to eliminate redundant computation.
- **Lazy Loading**: Heavy map (`MissionMap`) and frame preview (`AnnotatedFramePreview`) modules are lazy-loaded via `React.lazy`.

---

## Limitations & Future Work

- **Demo Inference & Synthetic Telemetry**: Without trained YOLO weights and live UAV feeds, `VisionService` runs deterministic demo detections and simulated positional error benchmarks (`±3.8 m` demo target). Real-world accuracy requires sensor calibration and field validation.
- **Cloud Persistence**: `StorageBackend` (`storage_service.py`) defines an abstract contract with `LocalJsonStorageBackend` active today and `CloudStorageAdapterStub` ready to wire to **Firebase/Firestore** and **Google Cloud Storage**.
- **Live RTSP/WebRTC Ingest**: Future iterations can stream live drone telemetry over WebSockets and integrate real-time DEM (Digital Elevation Model) terrain intersection for oblique camera orthorectification.

---

## Evaluation-Requirement Mapping

| Requirement | Implementation in RescueLens AI |
| --- | --- |
| Multi-source data | `UploadView` + `upload_service.py` (UAV video, images, before-image, telemetry CSV) |
| Multi-temporal data | `MultiTemporalComparison.tsx` (draggable slider, side-by-side, damaged region overlays) |
| Important-object detection | `VisionService` (`person`, `vehicle`, `building`, `road_blockage`, `flood_zone`) |
| Georeferencing | `GeoreferenceService` + GeoJSON/CSV exports with timestamp, bbox, lat/lon |
| Damage/affected area assessment | Flood zone polygons (`3.64 sq km`), changed-area summary, building & road impact counts |
| Geospatial response planning | Map overlays for hospitals, shelters, blocked roads, rescue route + `Resource Allocator` |
| Agentic AI | `AgentPipeline` (`Vision Agent`, `Geo Agent`, `Risk Agent`, `Gemini Response Agent`) |
| Annotated video analytics | `AnnotatedFramePreview.tsx` with `1/10` frame timeline scrubber & bounding boxes |
| Explainable recommendations | 5-factor `PriorityBreakdown` + Gemini `evidence_ids` + allocation rationale |
| Human review & privacy | Verification workflow (`verified`/`rejected`/`needs_review`), operator approval gate, Public Privacy blur/redaction |
| Accuracy target | Demo `Mean Positional Error (±3.8 m)` displayed with field-validation disclaimer |
