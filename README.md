# ChargeGuard AI

**Issuer-Adaptive Chargeback & Friendly-Fraud Defense Agent powered by [Hindsight](https://github.com/vectorize-io/hindsight).**

Merchants lose ~70% of payment disputes they fight—not because they lack proof, but because every card-issuing bank (Chase, Amex, Citi) enforces unwritten, shifting evidence rules, and repeat friendly-fraudsters rotate emails across weeks. Stateless LLMs submit generic rebuttals and repeat the same expensive losses.

ChargeGuard AI gives a chargeback defense agent **persistent negative memory**, **cross-dispute entity memory**, and **temporal rule-drift override** using Vectorize Hindsight.

---

## How Hindsight Memory Drives the Workflow

1. **Negative Memory (Learning from Bank Rejections):** When a bank rejects an evidence packet, ChargeGuard calls `hindsight.retain()` with the structured rejection reason and missing artifacts. On the next dispute for that `(bank, reason_code)`, `hindsight.recall()` pulls the exact failure lesson so the agent never repeats a losing packet.
2. **Cross-Dispute Entity Memory:** Even when a repeat friendly-fraudster opens a new dispute weeks later under a brand-new email, Hindsight recalls prior confirmed fraud tied to the same shipping address and device fingerprint.
3. **Temporal Policy-Drift Override:** When an issuer silently changes its evidence requirements mid-stream (e.g., Chase Q4 >$1,000 rule requiring 3DS + signed carrier POD), the agent loses once on the stale rule, retains the superseding rejection, marks the old rule as `SUPERSEDED`, and wins the very next dispute.

---

## Architecture

```text
Incoming Dispute (JSON)
        │
        ▼
Hindsight Recall (Bank Rules + Entity Fingerprint)
        │
        ▼
Groq Defense Agent (openai/gpt-oss-120b / qwen/qwen3-32b w/ JSON retry fallback)
        │
        ▼
Deterministic Issuer Adjudicator (Transparent Rule Checklist + Live Q4 Policy Shift Toggle)
        │
        ▼
Hindsight Retain (Structured Win/Loss + Superseding Policy Drift Lesson)
```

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

---

## Interactive 5-Dispute Walkthrough

1. **Dispute #1 (`$1,450` Chase `10.4`, Memory OFF):** Stateless baseline submits standard invoice + delivery receipt → **LOST** (*missing AVS + IP login log*). Rejection is retained in Hindsight.
2. **Dispute #2 (`$2,100` Chase `10.4`, Memory ON):** Hindsight recalls Dispute #1's rejection → agent attaches AVS + IP log → **WON (`+$2,100`)**.
3. **Dispute #3 (`$890` Amex `13.1`, Memory ON):** New email, same apartment & device as a 3-week-old fraud case → Hindsight surfaces the entity link → **WON (`+$890`) + Fraud Alert**.
4. **Dispute #4 (`$1,600` Chase `10.4`, Chase Q4 Policy Shift ON):** Bank changes rules mid-stream → agent applies old memory and **LOSES ONCE** → retains superseding Q4 policy lesson.
5. **Dispute #5 (`$1,850` Chase `10.4`, Chase Q4 Policy Shift ON):** Agent recalls superseding rejection, marks old Chase rule `SUPERSEDED`, attaches 3DS token + signed POD → **WON (`+$1,850`)**.

---

## Tech Stack
- **Memory Layer:** [Hindsight](https://hindsight.vectorize.io/) (`@vectorize-io/hindsight-client`)
- **Inference:** Groq (`groq-sdk` with automatic model & JSON fallback)
- **App Framework:** Next.js App Router, React, TypeScript
