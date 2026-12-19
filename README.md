<div align="center">

# Response Innovator

**Autonomous Multi-Agent AI Video Forensics & Public-Safety Surveillance Platform**

Upload or drop any surveillance video into a camera panel (`C1`–`C4`). Seven coordinated AI agents automatically analyze the footage, classify incidents, correlate past cases via Hindsight Memory, compute response priority, generate a standalone Evidence Workbench report, and dispatch email alerts with clip evidence.

![React](https://img.shields.io/badge/React-19-22c55e?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-10b981?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-059669?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-14b8a6?style=flat-square&logo=tailwindcss&logoColor=white)
![Groq](https://img.shields.io/badge/Groq-Vision_%26_Reasoning-34d399?style=flat-square)
![Vercel](https://img.shields.io/badge/Deploy-Vercel-04140c?style=flat-square&logo=vercel&logoColor=white)
![License](https://img.shields.io/badge/License-Apache_2.0-84cc16?style=flat-square)

[Architecture](#architecture) · [7-Agent Pipeline](#7-agent-pipeline) · [Features](#key-features) · [API Reference](#api-reference) · [Quick Start](#quick-start) · [Deployment](#deployment)

</div>

---

## Overview

**Response Innovator** transforms passive CCTV video uploads into an autonomous, end-to-end investigation workflow with zero manual trigger buttons:

- **Instant Auto-Analysis:** Dropping a video into `C1`–`C4` immediately invokes all seven agents.
- **High-Recall Incident Detection:** Detects **Accident**, **Theft**, **Violence**, **Harassment**, **Fire / Hazard**, **Suspicious Activity**, and **Normal** scenes.
- **Serverless-Friendly Scale:** Browser-side 2×2 HD storyboard packing supports **any video size** while staying far below Vercel's `4.5 MB` request limit and Groq's `7,000` ITPM free-tier rate cap.
- **Dedicated Evidence Workbench:** Every analyzed case gets a shareable standalone report URL (`/workbench/:caseId`) with storyboard snapshots, chronological timeline, Hindsight Memory matches, full agent audit log, interactive Q&A, and Print/PDF export.
- **Actionable Alert Dispatch:** Agent 7 prepares complete email alerts with clip evidence and Workbench links, delivering via **Gmail SMTP (Nodemailer)** or **Resend**, with one-click `mailto:` and copy fallbacks.

---

## Architecture

### System Overview

```mermaid
flowchart TD
    Home["Yggdrasil Landing Page (/)"] --> Dash["Control Dashboard (/dashboard)"]
    Dash --> CamGrid["Camera Feeds Workspace (C1-C4)"]
    CamGrid --> Storyboard["Browser Storyboard Engine (2x 2x2 HD Sheets, 8 Frames)"]

    subgraph Agents["7-Agent Autonomous Investigation Pipeline"]
        direction TB
        A5["Agent 5: Orchestrator Agent"]
        A1["Agent 1: Camera / Video Monitoring Agent"]
        A2["Agent 2: Incident Classification Agent"]
        A3["Agent 3: Investigation Agent"]
        A4["Agent 4: Hindsight Memory Agent"]
        A6["Agent 6: Prioritisation Agent"]
        A7["Agent 7: Alert & Response Agent"]

        A5 --> A1 --> A2 --> A3 --> A4 --> A6 --> A7
    end

    Storyboard --> A5

    subgraph API["Serverless API Layer (Vercel / Vite Middleware)"]
        GeminiAPI["POST /api/gemini"]
        AlertAPI["POST /api/send-alert"]
    end

    subgraph AI["AI Inference Providers"]
        Vision["Groq Vision (qwen/qwen3.8-27b)"]
        Reasoning["Groq Reasoning (openai/gpt-oss-120b / 20b)"]
        Fallback["Google Gemini (Optional Fallback)"]
    end

    A1 --> GeminiAPI
    A2 --> GeminiAPI
    A3 --> GeminiAPI
    GeminiAPI --> Vision
    GeminiAPI --> Reasoning
    GeminiAPI -. "fallback" .-> Fallback

    A4 <--> Memory[("Hindsight Memory (localStorage, Deduplicated)")]
    A7 --> AlertAPI
    A7 --> Queue["Incident Queue (Severity-Sorted Cards)"]
    Queue --> Workbench["Standalone Evidence Workbench (/workbench/:caseId)"]
    AlertAPI --> Mail["Email Alert (HTML + Evidence Snapshot + Link)"]
```

### End-to-End Execution Flow

```mermaid
sequenceDiagram
    actor User
    participant UI as "Camera Feeds (C1-C4)"
    participant SB as "Storyboard Engine"
    participant Orch as "Agent 5 (Orchestrator)"
    participant API as "POST /api/gemini"
    participant Mem as "Agent 4 (Hindsight Memory)"
    participant Alert as "Agent 7 (Alert & Response)"
    participant Mail as "POST /api/send-alert"

    User->>UI: Upload or drop video into camera slot
    UI->>Orch: Auto-start pipeline (no Start button)
    Orch->>SB: Extract 8 HD keyframes (4% to 94% duration)
    SB-->>Orch: 2x 1280x720 2x2 labeled storyboard sheets
    Orch->>API: Analyze frames (Groq Vision -> Groq Reasoning)
    API-->>Orch: Normalized forensic JSON report
    Orch->>Mem: Match against stored cases (deduplicated)
    Mem-->>Orch: Similarity matches & recurrence boost
    Orch->>Alert: Compute P1-P4 priority, SLA & Workbench URL
    Alert-->>UI: Update Incident Queue & camera badge (RED/YELLOW/GREEN)
    opt Recipient email configured
        Alert->>Mail: Send HTML alert + storyboard JPEG + Workbench link
        Mail-->>Alert: Delivery confirmation or fallback status
    end
    User->>UI: Click "Review" -> Open /workbench/:caseId
```

---

## 7-Agent Pipeline

| # | Agent | Responsibility | Key Output |
| :-: | :--- | :--- | :--- |
| **5** | **Orchestrator Agent** | Initializes case ID, routes execution across all agents, tracks timing, and handles failures | Case lifecycle & audit state |
| **1** | **Camera / Video Monitoring Agent** | Samples 8 chronological HD keyframes and scans them with Groq Vision (`qwen/qwen3.8-27b`) | Per-frame visual observations & suspicion signal |
| **2** | **Incident Classification Agent** | Classifies the incident strictly from observed visual evidence | `Accident`, `Theft`, `Violence`, `Harassment`, `Fire / Hazard`, `Suspicious Activity`, or `Normal` |
| **3** | **Investigation Agent** | Synthesizes structured forensic evidence via `openai/gpt-oss-120b` (`reasoning_effort: "low"`) | `MM:SS` timeline, entities, observations, narrative, conclusion & Q&A |
| **4** | **Hindsight Memory Agent** | Persists cases in deduplicated browser memory and correlates recurring patterns | Ranked prior incident matches (`similarity %` & shared signals) |
| **6** | **Prioritisation Agent** | Scores urgency from suspicion level, risk tier, incident class, and hindsight recurrence | `P1 - CRITICAL` to `P4 - LOW`, score (`0–100`), SLA & actions |
| **7** | **Alert & Response Agent** | Builds standalone `/workbench/:caseId` URL, packages storyboard clip evidence, and dispatches alerts | Direct email (SMTP/Resend), `mailto:`, copyable alert & snapshot download |

---

## Engineering Design: 2×2 HD Storyboard Packing

| Metric | 9 Separate Raw Frames | Single 3×3 Grid | **2× 2×2 HD Storyboards (Current)** |
| :--- | :---: | :---: | :---: |
| **Frame Resolution** | Varies (often blocked > 4.5 MB) | `336×188 px` (soft) | **`634×354 px` (HD crisp)** |
| **Frames Analyzed** | 9 (3 sequential requests) | 9 (1 request) | **8 (1 single vision request)** |
| **Groq Input Tokens** | ~19,000 (hits 7k ITPM limit) | ~785 | **~1,570 (~22% of 7k limit)** |
| **Serverless Payload** | Fails on large videos | ~200 KB | **~350 KB (≪ 4.5 MB limit)** |
| **Black-Frame Guard** | None | None | **5–94% range + retry check** |

Additional reliability safeguards:
- Waits for `loadeddata`/`canplay` and a paint frame after every seek, retrying once if a decoded tile is near-black.
- Uses `reasoning_effort: "low"` and `max_completion_tokens: 3500` on Stage 2 synthesis to prevent truncated JSON.
- Automatically waits and retries once on HTTP `429` responses (respecting `retry-after`).
- Normalizes all AI JSON outputs server-side so the UI never crashes on malformed fields.

---

## Key Features

- **Interactive Yggdrasil Entry (`/`):** Full-viewport glowing neural-network landing page with pan, zoom, and click-to-enter from the golden heart, any branch/node, or **Enter Dashboard →**.
- **Dynamic Camera Feeds (`C1`–`C4`):** Displays only projected panels (1 blank `C1` slot when empty; dynamically scales for 1–4 feeds). Loaded clips auto-play with status badges (`RED`, `YELLOW`, `GREEN`, `SCANNING`), detection overlays, **Replace**, **Delete**, and **Fullscreen** modal controls.
- **Deduplicated Incident Queue:** Prevents duplicate cards across re-uploads (`fileName` + `fileSizeMB` + `id`), includes an in-flight run guard, per-item **Remove**, **Clear**, and **Review →** actions.
- **Standalone Evidence Workbench (`/workbench/:caseId`):** Shareable full report displaying executive summary, risk/suspicion/confidence metrics, 2×2 HD evidence storyboard sheet, official narrative, timeline, entities, observations, Hindsight correlations, 7-agent audit trail, interactive Groq Q&A, **Copy Link**, and **Print / PDF**.
- **Dual Email Delivery:** Supports **Gmail SMTP (`nodemailer`)** and **Resend REST API** with automatic fallback to pre-filled `mailto:`, clipboard copy, and JPEG evidence download.

---

## Routes

| Path | Component | Purpose |
| :--- | :--- | :--- |
| `/` | `YggdrasilHome` | Interactive Yggdrasil neural tree entry screen |
| `/dashboard` | `App` → `CameraFeedsWorkspace` | Control dashboard, `C1`–`C4` feeds, Incident Queue & 7-Agent pipeline |
| `/workbench/:caseId` | `EvidenceWorkbench` | Standalone complete forensic report & interactive Q&A |

---

## API Reference

### `POST /api/gemini`

Dispatches AI analysis and follow-up Q&A actions through Groq (with optional Gemini fallback).

| Action | Provider | Description |
| :--- | :--- | :--- |
| `analyzeVideoFrames` | Groq Vision + Reasoning | Two-stage storyboard analysis returning normalized `InvestigationReport` JSON |
| `askEvidenceQuestion` | Groq Reasoning | Answers investigator follow-up questions strictly from report evidence |
| `analyzeVideo` | Gemini (optional) | Legacy inline video endpoint when `GEMINI_API_KEY` is configured |

### `POST /api/send-alert`

Sends an incident alert email containing priority metadata, incident summary, direct **Evidence Workbench** link, and optional base64 JPEG storyboard attachment.

```json
{
  "to": "recipient@example.com",
  "subject": "[P1 - CRITICAL] Accident Detected — Case RI-...",
  "text": "Alert message body...",
  "workbenchUrl": "https://your-app.vercel.app/workbench/RI-...",
  "caseId": "RI-...",
  "priorityLevel": "P1 - CRITICAL",
  "storyboardBase64": "<optional base64 jpeg>"
}
```

Uses `GMAIL_USER` + `GMAIL_APP_PASSWORD` first if configured, then `RESEND_API_KEY`. When neither is configured, returns `{ "sent": false, "configured": false, "reason": "..." }` so the UI surfaces `mailto:` and copy options cleanly.

---

## Quick Start

### Prerequisites
- **Node.js** 18+
- **Groq API Key** (from [console.groq.com](https://console.groq.com))

### Local Setup

```bash
# 1. Clone the repository
git clone https://github.com/Rishikvelagapudi/Invfinity-Invasion.git
cd Invfinity-Invasion

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env
```

Edit `.env`:

```env
# Required for video analysis & Q&A
GROQ_API_KEY="YOUR_GROQ_API_KEY"

# Optional — Direct Email Delivery (Option 1: Gmail SMTP App Password)
GMAIL_USER="your-email@gmail.com"
GMAIL_APP_PASSWORD="YOUR_16_CHAR_APP_PASSWORD"

# Optional — Direct Email Delivery (Option 2: Resend API)
RESEND_API_KEY="YOUR_RESEND_API_KEY"
ALERT_FROM_EMAIL="Response Innovator <onboarding@resend.dev>"

# Optional — Legacy fallback provider
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
```

```bash
# 4. Run development server (serves frontend + /api/gemini + /api/send-alert)
npm run dev
```

Visit **`http://localhost:3000/`**.

### Production Build

```bash
npm run build
npm run preview
```

---

## Deployment

### Vercel

1. Import **`Rishikvelagapudi/Invfinity-Invasion`** into Vercel (framework preset: **Vite**, output directory: `dist`).
2. Configure environment variables under **Project Settings → Environment Variables**:
   - `GROQ_API_KEY` *(required)*
   - `GMAIL_USER` + `GMAIL_APP_PASSWORD` **or** `RESEND_API_KEY` *(optional, for automated emails)*
3. Deploy. [`vercel.json`](vercel.json) configures SPA rewrites for `/`, `/dashboard`, and `/workbench/:caseId`, serverless routing for `/api/*`, and `maxDuration: 60` for `api/gemini.ts`.

---

## Project Structure

```text
├── api/
│   ├── gemini.ts                     # Groq Vision + Reasoning handler & normalizer
│   └── send-alert.ts                 # Email dispatch (Gmail SMTP / Resend)
├── public/
│   ├── home-page.html                # Standalone Yggdrasil entry page
│   └── ...                           # Static icons & visual assets
├── src/
│   ├── components/
│   │   ├── YggdrasilHome.tsx         # Interactive glowing tree home page
│   │   ├── CameraFeedsWorkspace.tsx  # Dynamic C1–C4 feeds & Incident Queue
│   │   ├── AgentPipelinePanel.tsx    # Live 7-agent cards & Agent 7 alert controls
│   │   ├── EvidenceWorkbench.tsx     # Standalone /workbench/:caseId report page
│   │   └── MovingBackground.tsx      # Animated emerald particle background
│   ├── services/
│   │   ├── agentPipeline.ts          # 7-agent orchestrator, memory & priority engine
│   │   └── geminiService.ts          # 2x2 HD storyboard extractor & API client
│   ├── App.tsx                       # Client routing & dashboard shell
│   ├── index.css                     # Tailwind v4 theme tokens & home styles
│   └── types.ts                      # Shared TypeScript domain interfaces
├── .env.example                      # Safe environment variable template
├── vercel.json                       # Rewrites & serverless timeout configuration
├── vite.config.ts                    # Vite config & local /api/* middleware
└── LICENSE                           # Apache 2.0 License
```

---

## Security & Privacy

- All API keys and SMTP credentials are loaded exclusively from server-side environment variables and are **never** exposed to browser bundles or committed to Git (`.env*` is gitignored).
- Hindsight Memory and Evidence Workbench case snapshots are stored locally in browser `localStorage` on the user's device.
- Rotate any API keys or app passwords immediately if shared outside `.env` / Vercel secrets.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Motion, Lucide React
- **AI Inference:** Groq API (`qwen/qwen3.8-27b`, `openai/gpt-oss-120b`, `openai/gpt-oss-20b`), optional Google GenAI fallback
- **Backend & Email:** Vercel Serverless Functions, Nodemailer (Gmail SMTP), Resend REST API
- **Storage:** Client-side `localStorage` (deduplicated case history & memory)

---

## License

This project is licensed under the [Apache License 2.0](LICENSE).
