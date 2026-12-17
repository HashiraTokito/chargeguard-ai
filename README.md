# ChargeGuard AI

**Every lost dispute makes your next one winnable.**  
An issuer-adaptive chargeback & friendly-fraud defense agent powered by [Hindsight](https://github.com/vectorize-io/hindsight) (two-bank isolation, `createBank` domain missions, tag-scoped `recall`, `retain`, persistent **Mental Models**, and `reflect`).

> **Live Demo:** Deploy to Vercel (see [Deploy to Vercel](#deploy-to-vercel) below) and paste your `https://<your-app>.vercel.app` URL here. Includes an offline **Replay recorded run** fallback (`/replay.json`).

---

## Why ChargeGuard AI Exists

E-commerce and SaaS merchants lose representments not because they lack proof, but because every card-issuing bank (Chase, Amex, Citi) enforces unwritten, shifting evidence rules—and pulling paid compliance artifacts (3DSv2 ACS tokens, signed carrier PODs, SIEM logs) costs real money and turnaround time. Stateless LLMs either submit cheap generic rebuttals and lose, or dump everything and hit network packet caps.

ChargeGuard AI gives a representment agent **all three Hindsight memory primitives**:
1. **Negative Memory (`retain` + `recall`):** Retains raw issuer denial notices (without pre-written prompt hacks) so the agent learns which paid artifacts are actually worth pulling for each `(bank, reason_code)`.
2. **Cross-Dispute Entity Memory (`recall`):** Catches repeat friendly-fraudsters who rotate emails across weeks (e.g., Amex `C08` disputes sharing the same apartment unit and device fingerprint).
3. **Evolving Issuer Playbook (`reflect`):** Synthesizes a live, human-readable Issuer Evidence Playbook from stored wins, denials, and superseding policy updates—plus a **Teach Live** console where operators can paste any raw bank rejection letter and watch the agent adapt immediately.

---

## Production Architecture & Two-Scope Memory Moat

```text
Incoming Dispute (JSON)
        │
        ▼
Hindsight Recall (Bank Rules + Entity Fingerprint)
        │
        ▼
Groq Defense Strategist (Cost-Constrained, Max 4 Artifacts, JSON Retry Fallback)
        │
        ▼
Deterministic Issuer Adjudicator (Transparent Rule Checklist + Live Q4 Policy Shift)
        │
        ▼
Hindsight Retain (Raw Issuer Verdict Notice) ──▶ Hindsight Reflect (Live Issuer Playbook)
```

- **Two-Bank Isolation (Shipped):** Every session provisions two isolated Hindsight banks with separate domain missions: a **private merchant bank** (`<session>-merchant`, holding customer emails, addresses, device fingerprints, and friendly-fraud links) and a **shared anonymized issuer playbook bank** (`<session>-issuer`, holding zero-PII card-issuer denial rules and a persistent `issuer-playbook` **Mental Model** with `refreshAfterConsolidation: true`).
- **Custom Dispute Testing:** Use the **+ Custom** button in the Dispute Queue to test any bank, reason code, amount, shipping address, or device fingerprint live against Hindsight memory.
- **Development Workflow:** Built and coordinated using **Band AI desktop** alongside Groq (`openai/gpt-oss-120b` / `openai/gpt-oss-20b` / `qwen/qwen3.8-27b`) and Vectorize Hindsight Cloud.

---

## Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your keys:
```env
HINDSIGHT_API_KEY=your_hindsight_api_key
HINDSIGHT_BASE_URL=https://api.hindsight.vectorize.io
GROQ_API_KEY=your_groq_api_key
```

### 3. Run Locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

### Deploy to Vercel
1. Import this GitHub repository in [Vercel](https://vercel.com/new) (Framework Preset: **Next.js**).
2. Add the following Environment Variables in **Project Settings → Environment Variables** (never commit `.env.local`):
   - `HINDSIGHT_API_KEY`
   - `HINDSIGHT_BASE_URL` (`https://api.hindsight.vectorize.io`)
   - `GROQ_API_KEY`
3. Deploy and paste the resulting production URL at the top of this README.

---

## Interactive 5-Dispute Walkthrough

1. **Dispute #1 (`$1,450` Chase Visa `10.4`, Memory OFF):** Cost-conscious stateless baseline submits `$0` invoice + delivery receipt → **LOST** (*missing AVS + IP login log*). Raw bank denial notice is retained in Hindsight.
2. **Dispute #2 (`$2,100` Chase Visa `10.4`, Memory ON):** Hindsight recalls Dispute #1's denial → agent pays `$35` to pull AVS + IP log → **WON (`+$2,100`)**. Click **Compare OFF vs ON** to see stateless vs. Hindsight side-by-side on the exact same dispute.
3. **Dispute #3 (`$890` Amex `C08`, Memory ON):** New email, same apartment & device as a 3-week-old friendly-fraud case → Hindsight surfaces the entity link → **WON (`+$890`) + Fraud Alert**.
4. **Dispute #4 (`$1,600` Chase Visa `10.4`, Chase Q4 Policy Shift ON):** Bank silently updates rules for orders > `$1,000` → agent applies old memory and **LOSES ONCE** → retains raw Q4 denial notice.
5. **Dispute #5 (`$1,850` Chase Visa `10.4`, Chase Q4 Policy Shift ON):** Agent recalls the newer denial, marks old Chase rule `SUPERSEDED`, pulls 3DS token + signed carrier POD → **WON (`+$1,850`)**. Open the **Playbook (`reflect`)** tab to inspect Hindsight's synthesized rules, or use **Teach Live** to paste a brand-new bank rejection letter.

---

## Honest Limitations
- **Simulated Issuer Adjudicator:** Card-issuer adjudication is deterministically simulated in `src/lib/adjudicator.ts` so policy shifts and before/after memory benchmarks are reproducible without live bank settlement delays.
- **Synthetic Merchant Evidence:** Evidence artifacts (AVS, IP logs, 3DS tokens, signed PODs) are realistic synthetic payloads modeling Stripe/Shopify dispute schemas.

---

## Tech Stack
- **Memory Layer:** [Hindsight](https://hindsight.vectorize.io/) (`@vectorize-io/hindsight-client` — `retain`, `recall`, `reflect`)
- **Inference:** Groq (`groq-sdk` with automatic model & JSON fallback)
- **App Framework:** Next.js App Router, React, TypeScript
