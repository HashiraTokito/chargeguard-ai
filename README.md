<div align="center">

<img src="docs/images/hero-banner.jpg" alt="ChargeGuard AI — Issuer-Adaptive Chargeback Defense" width="100%" />

# ChargeGuard AI

### **Every lost dispute makes your next one winnable.**

*An issuer-adaptive chargeback & friendly-fraud defense agent powered by [Hindsight](https://github.com/vectorize-io/hindsight) two-bank persistent memory, tag-scoped recall, persistent Mental Models, and real-time Groq streaming.*

<p align="center">
  <a href="https://chargeguard-ai-jet.vercel.app/" target="_blank">
    <img src="https://img.shields.io/badge/Live_Demo-Launch_on_Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo on Vercel" />
  </a>
  <a href="https://www.youtube.com/watch?v=ql-mrrrgpZk" target="_blank">
    <img src="https://img.shields.io/badge/Watch_Demo-YouTube_1080p-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="Watch Live Demo on YouTube" />
  </a>
  <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FHashiraTokito%2Fchargeguard-ai&env=HINDSIGHT_API_KEY,HINDSIGHT_BASE_URL,GROQ_API_KEY&project-name=chargeguard-ai&repository-name=chargeguard-ai" target="_blank">
    <img src="https://img.shields.io/badge/Deploy-One--Click_Vercel-6366f1?style=for-the-badge&logo=vercel&logoColor=white" alt="Deploy with Vercel" />
  </a>
  <a href="https://hindsight.vectorize.io/" target="_blank">
    <img src="https://img.shields.io/badge/Memory-Hindsight_Cloud-06b6d4?style=for-the-badge&logo=databricks&logoColor=white" alt="Hindsight Docs" />
  </a>
  <a href="https://github.com/vectorize-io/hindsight" target="_blank">
    <img src="https://img.shields.io/badge/GitHub-vectorize--io%2Fhindsight-1e293b?style=for-the-badge&logo=github&logoColor=white" alt="Hindsight GitHub" />
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16.5-black?style=flat-square&logo=next.js" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Inference-Groq_LLM-f55036?style=flat-square" alt="Groq" />
  <img src="https://img.shields.io/badge/Memory-Two--Bank_Hindsight-6366f1?style=flat-square" alt="Hindsight Memory" />
</p>

> **Live App:** [https://chargeguard-ai-jet.vercel.app/](https://chargeguard-ai-jet.vercel.app/) • **Demo Video:** [Watch on YouTube](https://www.youtube.com/watch?v=ql-mrrrgpZk) • **Offline Fallback:** [Open Recorded Replay](https://chargeguard-ai-jet.vercel.app/war-room?replay=1) (`/public/replay.json`).

</div>

---

## Table of Contents

- [Why ChargeGuard AI Exists](#why-chargeguard-ai-exists)
- [How Hindsight Memory Powers the Agent](#how-hindsight-memory-powers-the-agent)
- [Two-Bank System Architecture](#two-bank-system-architecture)
- [Measured Before vs. After Results](#measured-before-vs-after-results)
- [Key Real-Time Features](#key-real-time-features)
- [Interactive 5-Dispute Walkthrough](#interactive-5-dispute-walkthrough)
- [API Endpoints](#api-endpoints)
- [Quick Start & Local Setup](#quick-start--local-setup)
- [One-Click Deploy to Vercel](#one-click-deploy-to-vercel)
- [Honest Limitations & Engineering Lessons](#honest-limitations--engineering-lessons)
- [Future Scope & Production Roadmap](#future-scope--production-roadmap)
- [Tech Stack & Workflow](#tech-stack--workflow)

---

## Why ChargeGuard AI Exists

E-commerce and SaaS merchants lose billions every year to **friendly fraud** and **chargeback representment denials**—not because they lack proof, but because of three operational realities:

1. **Unwritten, Shifting Issuer Rules:** Chase Visa (`10.4`), American Express (`C08`), and Citi enforce different, constantly shifting evidence expectations (such as sudden Q4 high-value rules for orders over `$1,000`).
2. **Real Evidence Pull Costs & Packet Caps:** Pulling compliance artifacts costs real money and turnaround time (`$15` AVS gateway lookup, `$20` SIEM IP/session audit, `$35` signed carrier POD, `$45` 3DSv2 ACS cryptogram), and card networks reject oversized packets (**strict 4-artifact cap**).
3. **Stateless LLMs Repeat Expensive Mistakes:** Without persistent memory, an LLM either submits cheap `$0` generic packets and loses every `$2,100` representment, or blindly dumps artifacts and violates network packet limits.

**ChargeGuard AI solves this by making [agent memory](https://vectorize.io/what-is-agent-memory) the core decision engine.** Every lost representment, confirmed repeat-fraudster, and bank policy shift is retained in Hindsight so the next dispute is won automatically.

---

## How Hindsight Memory Powers the Agent

ChargeGuard AI uses **five distinct Hindsight capabilities** from `@vectorize-io/hindsight-client` rather than treating memory as flat vector search:

| Hindsight Capability | Where It Runs | What It Does in ChargeGuard AI |
| :--- | :--- | :--- |
| **Two-Bank Isolation** (`createBank`) | `src/lib/agent.ts` | Provisions `<session>-issuer` (zero-PII anonymized bank rules) and `<session>-merchant` (private customer PII & friendly-fraud history) with separate `retainMission` and `reflectMission` configs. |
| **Verbatim Forensic Extraction** (`retainExtractionMode: "verbatim"`) | `src/lib/agent.ts` | Configured on `<session>-merchant` so Hindsight preserves exact apartment units, shipping addresses, device fingerprints, and burner emails instead of summarizing them away. |
| **Tag-Scoped Recall** (`recall` + `tags` + `tagsMatch: "all_strict"`) | `src/lib/agent.ts` | Queries `<session>-issuer` strictly by `[bank, reasonCode]` so Chase `10.4` disputes never pull Amex `C08` noise—cutting recalled noise from `20–24` items down to `1–10`. |
| **Chronological Temporal Retain** (`retain` with `timestamp`) | `src/lib/agent.ts` | Retains natural-prose issuer notices with each dispute's chronological date (`orderDate`), allowing temporal superseding when a newer Q4 bank policy overrides an older rule. |
| **Persistent Mental Model** (`createMentalModel` + `refreshMentalModel` + `getMentalModel`) | `src/lib/agent.ts` | Maintains a live `issuer-playbook` Mental Model (`trigger: { refreshAfterConsolidation: true }`) on `<session>-issuer`, rendered as formatted Markdown in the **Playbook (Model)** tab. |

---

## Two-Bank System Architecture

<div align="center">
  <img src="docs/images/architecture-diagram.jpg" alt="ChargeGuard AI Two-Bank Hindsight Memory Architecture" width="100%" />
</div>

```mermaid
flowchart LR
    A["Incoming Dispute / Stripe Webhook"] --> B1["Hindsight Recall: Shared Issuer Bank\n(&lt;session&gt;-issuer | tags: bank + reasonCode)"]
    A --> B2["Hindsight Recall: Private Merchant Bank\n(&lt;session&gt;-merchant | verbatim forensic IDs)"]
    B1 --> C["Groq Defense Strategist\n(Cost-Constrained, Max 4 Artifacts, NDJSON Stream)"]
    B2 --> C
    C --> D["Issuer Adjudicator\n(Transparent Checklist + Q4 Policy Shift)"]
    D -->|Anonymized Verdict Notice| E1["Hindsight Retain → Issuer Bank"]
    D -->|Confirmed Repeat Fraud| E2["Hindsight Retain → Merchant Bank"]
    E1 --> F["Persistent Mental Model\n(issuer-playbook | refreshAfterConsolidation)"]
```

---

## Measured Before vs. After Results

Verified across **3 consecutive fresh-bank end-to-end runs** against live Hindsight Cloud + Groq:

| Metric | Stateless Baseline (Memory OFF) | ChargeGuard AI (Hindsight Two-Bank ON) |
| :--- | :---: | :---: |
| **Chase `10.4` (`$2,100` Dispute #2)** | `LOST (-$2,100)` — submitted `$0` invoice + delivery only | **`WON (+$2,100)`** — recalled Dispute #1 denial, pulled AVS + IP (`$35`) |
| **Amex `C08` (`$890` Dispute #3)** | `LOST (-$890)` — cannot discover cross-dispute fraud link | **`WON (+$890)` + Red Fraud Ring Alert** — matched `Apt 4B` & `dev_991a_ios` |
| **Chase Q4 Policy Drift (`$1,850` Dispute #5)** | `LOST (-$1,850)` — unaware of >`$1,000` rule change | **`WON (+$1,850)`** — superseded old rule, pulled 3DS + Signed POD |
| **Recalled Memory Precision (D2 / D3 / D5)** | `0` memories | **`2` / `1` / `10` targeted memories** (down from `14–24` before two-bank tag filtering) |
| **End-to-End 3×5 Arc Consistency** | Fails every non-trivial case | **15 / 15 PASS** across 3 fresh banks, zero HTTP 500s |

---

## Key Real-Time Features

- **Welcome Overview (`/`) & Live War Room (`/war-room`):** Executive landing page with 1-click entry into the live War Room or offline Recorded Replay.
- **Real-Time 4-Stage Streaming Pipeline (`POST /api/dispute/stream`):** Streams live NDJSON stage updates (`1. Hindsight Recall → 2. Groq Strategist → 3. Issuer Adjudicator → 4. Hindsight Retain`) with millisecond latencies as each stage executes.
- **Stripe Webhook Simulator (`POST /api/webhook/stripe`):** Fires live `charge.dispute.created` webhook payloads directly into the queue and trace log.
- **Custom Dispute Builder (`+ Custom`):** Enter any bank (`Chase`, `Amex`, `Citi`), reason code (`10.4`, `C08`), amount, customer email, shipping address, device fingerprint, and claim to test Hindsight memory live.
- **Split-Screen `Compare OFF vs ON`:** Runs Stateless vs. Hindsight side-by-side on the exact same dispute in one click.
- **Live Rejection Teaching (`Teach Live`):** Paste any raw bank rejection letter in natural prose; Hindsight retains it immediately and queues a Mental Model refresh.
- **1-Click Dossier Export & Persistence:** Download any completed representment dossier as **JSON** or copy as **Markdown**; full session state (`bankId`, verdicts, custom disputes, traces, playbook) persists across browser refreshes in `localStorage`.
- **Judge-Proof Resilience:** Per-IP sliding-window rate limits, per-bank run caps, automatic multi-model Groq failover (`openai/gpt-oss-120b` → `openai/gpt-oss-20b` → `qwen/qwen3.8-27b`), and an offline **Replay recorded run** fallback (`/replay.json`).

---

## Interactive 5-Dispute Walkthrough

1. **Dispute #1 (`$1,450` Chase Visa `10.4`, Memory OFF):** Cost-conscious stateless baseline submits `$0` invoice + delivery receipt → **LOST**. Raw anonymized denial notice is retained in `<session>-issuer`.
2. **Dispute #2 (`$2,100` Chase Visa `10.4`, Memory ON):** Tag-scoped recall retrieves Dispute #1's Chase `10.4` denial → agent pays `$35` for AVS + IP log → **WON (`+$2,100`)**. Click **Compare OFF vs ON** to see stateless vs. Hindsight side-by-side.
3. **Dispute #3 (`$890` Amex `C08`, Memory ON):** Brand-new email, same Austin apartment & device (`dev_991a_ios`) as a 3-week-old friendly-fraud case → `<session>-merchant` verbatim recall surfaces the match → **WON (`+$890`) + Repeat Fraud Ring Alert**.
4. **Dispute #4 (`$1,600` Chase Visa `10.4`, Chase Q4 Policy Shift ACTIVE):** Bank silently tightens >`$1,000` rules → agent applies prior memory and **LOSES ONCE** → retains chronological Q4 denial notice.
5. **Dispute #5 (`$1,850` Chase Visa `10.4`, Chase Q4 Policy Shift ACTIVE):** Agent recalls the newer Q4 denial, marks the older Chase rule `SUPERSEDED`, pulls 3DSv2 token + signed carrier POD → **WON (`+$1,850`)**. Open **Playbook (Model)** to view the refreshed Hindsight Mental Model, click **Webhook** to ingest a live Stripe event, or use **Teach Live** to inject a brand-new bank rule.

---

## API Endpoints

| Route | Method | Purpose |
| :--- | :---: | :--- |
| `/api/seed` | `POST` | Provisions `<session>-issuer` + `<session>-merchant` banks with domain missions, arms `issuer-playbook` Mental Model, and seeds historical fraud record `dp_hist_091`. |
| `/api/dispute/stream` | `POST` | Real-time NDJSON streaming pipeline emitting live progress events for Recall, Strategy, Adjudication, and Retain. |
| `/api/dispute/run` | `POST` | Standard JSON dispute execution & parallel `compareMode` (Memory OFF vs. ON side-by-side). |
| `/api/webhook/stripe` | `POST` | Parses Stripe-shaped `charge.dispute.created` webhook JSON into a live `DisputeCase`. |
| `/api/playbook` | `POST` | Refreshes and reads the persistent `issuer-playbook` Hindsight Mental Model (with `reflect()` fallback) plus private merchant fraud entities. |
| `/api/teach` | `POST` | Retains any operator-pasted raw bank rejection letter into `<session>-issuer` and queues a Mental Model refresh. |

---

## Quick Start & Local Setup

### Prerequisites
- **Node.js 20+** and `npm`
- A **Hindsight Cloud** API key ([ui.hindsight.vectorize.io](https://ui.hindsight.vectorize.io)) or local Hindsight instance
- A **Groq** API key ([console.groq.com](https://console.groq.com))

### 1. Clone & Install
```bash
git clone https://github.com/HashiraTokito/chargeguard-ai.git
cd chargeguard-ai
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your server-side keys (never commit `.env.local`):
```bash
cp .env.example .env.local
```

```env
HINDSIGHT_API_KEY=your_hindsight_api_key
HINDSIGHT_BASE_URL=https://api.hindsight.vectorize.io
GROQ_API_KEY=your_groq_api_key
```

### 3. Run Locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) for the Welcome overview, or go directly to [http://localhost:3000/war-room](http://localhost:3000/war-room).

### 4. Verify Lint & Production Build
```bash
npm run lint
npm run build
```

---

## One-Click Deploy to Vercel

1. Click the **Deploy on Vercel** button at the top of this README (or import `HashiraTokito/chargeguard-ai` at [vercel.com/new](https://vercel.com/new)).
2. Keep Framework Preset set to **Next.js**.
3. Add the three Environment Variables in **Project Settings → Environment Variables**:
   - `HINDSIGHT_API_KEY`
   - `HINDSIGHT_BASE_URL` = `https://api.hindsight.vectorize.io`
   - `GROQ_API_KEY`
4. Click **Deploy** to publish your own live instance.

---

## Honest Limitations & Engineering Lessons

- **Deterministic Simulated Adjudicator:** Real card-issuer representment takes 30–75 days across Stripe/Visa/Amex rails. `src/lib/adjudicator.ts` simulates issuer checklists deterministically so before/after memory benchmarks and live policy drift can be verified in seconds.
- **Synthetic Evidence Payloads:** Evidence artifacts and `$0`–`$45` pull costs model real Stripe/SIEM/carrier fees rather than calling paid UPS/FedEx/ACS production APIs.
- **Real Engineering Lessons Learned:**
  - *Forensic ID Loss Under Concise Extraction:* Moving fraud records into a dedicated merchant bank initially caused Hindsight's default concise extractor to drop exact apartment units and device IDs; switching `<session>-merchant` to `retainExtractionMode: "verbatim"` resolved it completely.
  - *Temporal Collisions:* Passing `new Date().toISOString()` on sequential demo runs crushed multi-day disputes onto the same date, breaking temporal superseding; retaining with each dispute's chronological `orderDate` restored clean recency ordering.
  - *Per-Model Token Budgets:* Reasoning models (`openai/gpt-oss-120b`) count thinking tokens against `max_completion_tokens`, while `qwen/qwen3.8-27b` enforces a `1000` OTPM cap on free tier—tuning per-model `reasoning_effort` and token limits eliminated HTTP 500 failovers.

---

## Future Scope & Production Roadmap

| Phase | Milestone | Impact |
| :--- | :--- | :--- |
| **Phase 1 — Live Gateway Webhooks** | Verify Stripe/Shopify/Adyen webhook signatures (`Stripe-Signature`), ingest real `charge.dispute.created` and `charge.dispute.closed` events, and auto-submit compiled PDF representment bundles via Stripe Disputes API. | Zero manual copy-paste; closed-loop learning from real 30–75 day bank outcomes. |
| **Phase 2 — Real Evidence Connectors** | Plug in live APIs for Stripe Radar/AVS/3DSv2 ACS, Datadog/Cloudflare SIEM login logs, and UPS/FedEx/DHL signed Proof of Delivery pulls with real-time cost tracking. | Replaces synthetic artifacts with verifiable production compliance proof. |
| **Phase 3 — Federated Cross-Merchant Network** | Promote `<session>-issuer` into a global, PII-scrubbed issuer intelligence bank shared across merchants while isolating each tenant's `<merchant>-private` bank via Clerk/Auth0 + Postgres. | One merchant's lost Chase or Amex dispute immediately protects every merchant on the network without leaking customer PII. |
| **Phase 4 — Enterprise Scale & Observability** | Move `retain()` to asynchronous background queues (`async: true`), back rate limits with Upstash Redis, add Slack/PagerDuty fraud-ring alerts, and expose Hindsight Mental Model version diffs (`getMentalModelHistory`) for compliance audits. | Sub-second representment latency and full auditability for finance & risk teams. |

---

## Tech Stack & Workflow

- **Memory Layer:** [Hindsight](https://hindsight.vectorize.io/) (`@vectorize-io/hindsight-client` — `createBank`, `retain`, `recall`, `createMentalModel`, `refreshMentalModel`, `getMentalModel`, `reflect`)
- **Inference:** [Groq](https://groq.com/) (`groq-sdk` with per-model reasoning effort & automatic multi-model failover)
- **Framework:** Next.js 16 App Router, React 19, TypeScript 5, `react-markdown`, `lucide-react`
- **Development Workflow:** Built and coordinated with **Band AI desktop** alongside Vectorize Hindsight Cloud and Groq.
