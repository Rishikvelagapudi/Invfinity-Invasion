# Response Innovator

An autonomous, multi-agent AI video forensics and public-safety surveillance platform built with **React 19**, **Vite**, **Tailwind CSS v4**, **Vercel Serverless Functions**, and **Groq Vision + Reasoning AI**.

Upload or drop any video into a camera panel (`C1`–`C4`) and all **7 autonomous agents** automatically extract chronological HD keyframes, detect incidents (accidents, theft, violence, harassment, fire/hazards, suspicious activity), correlate against prior cases in Hindsight Memory, prioritise response severity, generate a standalone **Evidence Workbench** report link, and prepare/send an email alert with attached clip evidence.

---

## System Architecture

```mermaid
flowchart TD
    Home["Yggdrasil Landing Page (/)<br/>Click glowing heart, branch, or Enter"] --> Dash["Response Innovator Dashboard (/dashboard)"]
    Dash --> CamGrid["Camera Feeds Workspace (C1–C4)<br/>Dynamic 1–4 Auto-Playing Video Panels"]
    CamGrid --> Storyboard["Browser Keyframe Engine<br/>2 x 2 HD Storyboard Sheets (8 Frames, 1280x720)"]

    subgraph Pipeline["7-Agent Autonomous Investigation Pipeline"]
        A5["Agent 5: Orchestrator Agent<br/>Coordinates workflow & state transitions"]
        A1["Agent 1: Camera / Video Monitoring Agent<br/>Groq Vision scan (qwen/qwen3.8-27b)"]
        A2["Agent 2: Incident Classification Agent<br/>Accident | Theft | Violence | Harassment | Fire/Hazard | Suspicious | Normal"]
        A3["Agent 3: Investigation Agent<br/>Timeline, entities, observations, Q&A & narrative"]
        A4["Agent 4: Hindsight Memory Agent<br/>Correlates against past stored incidents"]
        A6["Agent 6: Prioritisation Agent<br/>P1–P4 tier, score (0–100) & SLA window"]
        A7["Agent 7: Alert & Response Agent<br/>Workbench URL, clip snapshot & email alert"]

        A5 --> A1 --> A2 --> A3 --> A4 --> A6 --> A7
    end

    Storyboard --> A5

    subgraph Backend["Serverless API Layer (Vercel / Vite Dev Middleware)"]
        GeminiAPI["POST /api/gemini<br/>Two-stage Groq Vision + Reasoning<br/>(Optional Gemini fallback)"]
        AlertAPI["POST /api/send-alert<br/>Gmail SMTP (Nodemailer) or Resend API"]
    end

    A1 --> GeminiAPI
    A2 --> GeminiAPI
    A3 --> GeminiAPI
    A7 --> AlertAPI

    A4 <--> Memory[("Browser Hindsight Memory<br/>localStorage (Deduplicated)")]
    A7 --> Queue["Incident Queue<br/>Severity cards + Review links"]
    Queue --> Workbench["Standalone Evidence Workbench<br/>(/workbench/:caseId)<br/>Full report, storyboard, audit trail & Q&A"]
    AlertAPI --> Email["Email Alert<br/>Summary + Evidence Snapshot + Workbench Link"]
```

---

## 7-Agent Pipeline

| Agent | Name | Responsibility | Output |
| :--- | :--- | :--- | :--- |
| **Agent 5** | Orchestrator Agent | Coordinates execution order, state updates, retries, and error handling | Case ID & live pipeline progress |
| **Agent 1** | Camera / Video Monitoring Agent | Extracts 8 HD keyframes into two `1280×720` `2×2` chronological storyboards and scans them via Groq Vision | Frame-by-frame visual observations & suspicion signal |
| **Agent 2** | Incident Classification Agent | Classifies the incident strictly from visual evidence | `Accident`, `Theft`, `Violence`, `Harassment`, `Fire / Hazard`, `Suspicious Activity`, or `Normal` + risk & confidence |
| **Agent 3** | Investigation Agent | Builds structured forensic details from observed frames | Chronological `MM:SS` timeline, suspects/victims/witnesses, observations, narrative, conclusion, and Q&A |
| **Agent 4** | Hindsight Memory Agent | Compares current findings against previously stored incidents in browser memory | Similarity-ranked prior case matches & recurrence signals |
| **Agent 6** | Prioritisation Agent | Computes urgency combining suspicion score, risk level, incident severity, and hindsight recurrence | `P1 - CRITICAL` to `P4 - LOW`, score (`0–100`), SLA window & recommended actions |
| **Agent 7** | Alert & Response Agent | Generates a standalone Evidence Workbench link, attaches the storyboard snapshot, and prepares/sends email alerts | `/workbench/:caseId` link, mailto fallback, copyable alert & direct SMTP/Resend dispatch |

---

## Why 2×2 HD Storyboard Sheets?

Two engineering constraints affect serverless video AI:
1. **Vercel's hard `4.5 MB` request-body limit** on serverless functions prevents posting raw multi-megabyte videos inline.
2. **Groq's free-tier `qwen/qwen3.8-27b` cap** of **`7,000` input tokens/minute (ITPM)** and **max 3 images per request**.

To handle **any video size** reliably and accurately:
- The browser decodes the uploaded video locally and samples **8 evenly spaced frames** (4% to 94% of duration to skip fade-in/out black frames) with `loadeddata`/`canplay` readiness checks and black-frame retry.
- Frames are packed into **two `1280×720` `2×2` chronological storyboard sheets** (`634×354px` per frame, stamped `#1 [MM:SS]` through `#8 [MM:SS]`).
- **Stage 1 (`qwen/qwen3.8-27b`)** inspects both sheets in a single call using only **`~1,570` input tokens** (~22% of the 7,000 ITPM limit).
- **Stage 2 (`openai/gpt-oss-120b`, fallback `openai/gpt-oss-20b`)** synthesizes observations into a normalized JSON forensic report with `reasoning_effort: "low"` to avoid truncation.
- `api/gemini.ts` includes automatic `429` retry handling and defensive schema normalization.

---

## Application Routes

| Route | View | Description |
| :--- | :--- | :--- |
| `/` | Yggdrasil Home (`YggdrasilHome.tsx`) | Interactive glowing neural-network tree; click the heart, any branch/node, or **Enter Dashboard →** to enter |
| `/dashboard` | Response Innovator Dashboard | Green/emerald control center; click **Enter →** to launch **Response Indic** (`C1`–`C4` Camera Feeds, Incident Queue, and 7-Agent Panel) |
| `/workbench/:caseId` | Evidence Workbench (`EvidenceWorkbench.tsx`) | Standalone full report view with storyboard sheet, timeline, entities, Hindsight matches, 7-agent audit log, interactive Groq Q&A, Copy Link, and Print/PDF |

---

## Key Features

- **Dynamic Camera Panels (`C1`–`C4`)**: Displays only projected video panels (1 blank `C1` panel when empty; scales dynamically for 1–4 active feeds). Loaded feeds auto-play with `RED` / `YELLOW` / `GREEN` / `SCANNING` badges, overlay alerts, replace, delete, and fullscreen modal controls.
- **Zero-Click Auto-Analysis**: Dropping or uploading a video into any camera slot or via the top **Cam** button automatically triggers all 7 agents.
- **Deduplicated Incident Queue**: Deduplicates cases by `fileName` + `fileSizeMB` + `id` with an in-flight run guard, per-item **Remove**, **Clear**, and **Review →** buttons.
- **Real Email Alerts**: Supports **Gmail SMTP (`nodemailer`)** and **Resend API** via `POST /api/send-alert` with HTML + text summaries, Evidence Workbench link, and storyboard JPEG attachment (plus instant `mailto:` and Copy Alert fallbacks).
- **Interactive Follow-up Q&A**: Ask custom evidence questions inside any Evidence Workbench report powered by Groq reasoning models.

---

## Project Structure

```text
├── api/
│   ├── gemini.ts                  # Groq Vision + Reasoning analysis & Q&A (optional Gemini fallback)
│   └── send-alert.ts              # Email alert delivery (Gmail SMTP via Nodemailer or Resend API)
├── public/
│   ├── home-page.html             # Standalone copy of the Yggdrasil landing page
│   └── ...                        # Logos and visual assets
├── src/
│   ├── components/
│   │   ├── YggdrasilHome.tsx      # Interactive landing page canvas
│   │   ├── CameraFeedsWorkspace.tsx # Dynamic C1–C4 feeds & Incident Queue
│   │   ├── AgentPipelinePanel.tsx # Live 7-agent status & Agent 7 alert dispatch UI
│   │   ├── EvidenceWorkbench.tsx  # Standalone /workbench/:caseId full report view
│   │   ├── MovingBackground.tsx   # Animated emerald particle backdrop
│   │   ├── CommandTerminal.tsx    # Legacy command terminal component
│   │   ├── CrowdHeatmap.tsx       # Legacy crowd heatmap component
│   │   ├── LiveMonitorTerminal.tsx # Legacy live monitor component
│   │   └── TerminalButton.tsx     # Legacy terminal button component
│   ├── services/
│   │   ├── agentPipeline.ts       # 7-agent orchestrator, Hindsight memory & alert builder
│   │   └── geminiService.ts       # Storyboard builder & API client
│   ├── App.tsx                    # Routing, header, dashboard & Response Indic shell
│   ├── index.css                  # Tailwind v4 theme tokens & Yggdrasil styles
│   ├── main.tsx                   # React root entry point
│   └── types.ts                   # Shared TypeScript interfaces
├── home page.html                 # Original standalone Yggdrasil landing page
├── index.html                     # Vite HTML entry
├── vercel.json                    # Vercel rewrites & 60s function maxDuration
├── vite.config.ts                 # Vite config & local /api/* dev middleware
└── .env.example                   # Environment variable template
```

---

## Environment Variables

Copy `.env.example` to `.env` (never commit `.env`):

```env
# Primary AI provider (Groq Vision + Reasoning)
GROQ_API_KEY="YOUR_GROQ_API_KEY"

# Optional Email Delivery — Option 1: Gmail SMTP (16-char Google App Password)
GMAIL_USER="your-email@gmail.com"
GMAIL_APP_PASSWORD="YOUR_16_CHAR_APP_PASSWORD"

# Optional Email Delivery — Option 2: Resend API
RESEND_API_KEY="YOUR_RESEND_API_KEY"
ALERT_FROM_EMAIL="Response Innovator <onboarding@resend.dev>"

# Optional legacy fallback provider
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
```

---

## Local Development

**Prerequisites:** Node.js 18+

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# Edit .env with your GROQ_API_KEY (and optional Gmail/Resend credentials)

# 3. Start local dev server (serves frontend + /api/gemini + /api/send-alert)
npm run dev
```

Open **`http://localhost:3000/`**.

### Production Build

```bash
npm run build
npm run preview
```

---

## Deploying to Vercel

1. Import this repository in Vercel (`vite` framework, output directory `dist`).
2. Add your environment variables in **Project Settings → Environment Variables**:
   - `GROQ_API_KEY` (required for video analysis & Q&A)
   - `GMAIL_USER` + `GMAIL_APP_PASSWORD` *or* `RESEND_API_KEY` (optional for direct email alerts)
3. Deploy — `vercel.json` automatically configures SPA routing for `/`, `/dashboard`, `/workbench/:caseId`, serverless routes under `/api/*`, and `maxDuration: 60` for `api/gemini.ts`.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Motion, Lucide React
- **AI / Vision:** Groq API (`qwen/qwen3.8-27b`, `openai/gpt-oss-120b`, `openai/gpt-oss-20b`), optional Google GenAI fallback
- **Serverless & Email:** Vercel Serverless Functions, Nodemailer (Gmail SMTP), Resend REST API
- **Persistence:** Client-side `localStorage` (Hindsight Memory & Evidence Workbench cases)

---

## License

Licensed under the terms in [LICENSE](LICENSE).
