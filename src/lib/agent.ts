import { HindsightClient } from "@vectorize-io/hindsight-client";
import Groq from "groq-sdk";
import {
  DisputeCase,
  EvidenceKey,
  SEED_HISTORICAL_MEMORY,
} from "@/data/disputes";
import { AdjudicationResult, evaluateDispute } from "@/lib/adjudicator";

export interface RecalledMemoryItem {
  text: string;
  type: string;
  context?: string;
  occurredAt?: string;
}

export interface CitedMemory {
  text: string;
  status: "ACTIVE" | "SUPERSEDED" | "FRAUD_ALERT";
  reason: string;
}

export interface MemoryTraceEvent {
  id: string;
  timestamp: string;
  operation: "SEED" | "RECALL" | "RECALL_SKIPPED" | "RETAIN" | "ERROR";
  queryOrSummary: string;
  hitCount?: number;
  latencyMs?: number;
  details?: string;
}

export interface AgentRunResult {
  disputeId: string;
  bankId: string;
  memoryEnabled: boolean;
  chaseQ4PolicyShift: boolean;
  modelUsed: string;
  selectedEvidence: EvidenceKey[];
  rebuttalSummary: string;
  citedMemories: CitedMemory[];
  fraudAlert: boolean;
  fraudAlertReason?: string;
  recalledMemories: RecalledMemoryItem[];
  adjudication: AdjudicationResult;
  traces: MemoryTraceEvent[];
}

function getHindsightClient(): HindsightClient {
  const apiKey = process.env.HINDSIGHT_API_KEY?.trim();
  const baseUrl =
    process.env.HINDSIGHT_BASE_URL?.trim() || "https://api.hindsight.vectorize.io";

  if (!apiKey) {
    throw new Error("Missing HINDSIGHT_API_KEY in .env.local");
  }

  return new HindsightClient({ baseUrl, apiKey });
}

function getGroqClient(): Groq {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Missing GROQ_API_KEY in .env.local");
  }
  return new Groq({ apiKey });
}

/**
 * Seeds the 3-week-old confirmed friendly-fraud record into a fresh Hindsight bank
 * so Dispute 3 can demonstrate cross-dispute entity memory.
 */
export async function seedHistoricalFraudMemory(
  bankId: string
): Promise<MemoryTraceEvent> {
  const client = getHindsightClient();
  const start = Date.now();

  await client.retain(bankId, SEED_HISTORICAL_MEMORY.content, {
    timestamp: SEED_HISTORICAL_MEMORY.timestamp,
    context: "Historical confirmed friendly-fraud dispute record",
    tags: ["amex", "reason-13.1", "friendly-fraud", "watchlist"],
    async: false,
  });

  return {
    id: `trace_seed_${Date.now()}`,
    timestamp: new Date().toISOString(),
    operation: "SEED",
    queryOrSummary:
      "Seeded 3-week-old friendly-fraud record (dp_hist_091 — Apt 4B, 812 Pine St / dev_991a_ios)",
    latencyMs: Date.now() - start,
    details: SEED_HISTORICAL_MEMORY.content,
  };
}

interface ParsedAgentOutput {
  selectedEvidence: EvidenceKey[];
  rebuttalSummary: string;
  citedMemories: CitedMemory[];
  fraudAlert: boolean;
  fraudAlertReason?: string;
}

function extractJsonObject(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  const firstBrace = raw.indexOf("{");
  const lastBrace = raw.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    return raw.slice(firstBrace, lastBrace + 1);
  }
  return raw.trim();
}

async function callGroqWithFallback(
  systemPrompt: string,
  userPrompt: string,
  allowedKeys: Set<EvidenceKey>
): Promise<{ parsed: ParsedAgentOutput; modelUsed: string }> {
  const groq = getGroqClient();
  const models = [
    "openai/gpt-oss-120b",
    "qwen/qwen3-32b",
    "llama-3.3-70b-versatile",
  ];

  let lastError: unknown = null;

  for (const model of models) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const completion = await groq.chat.completions.create({
          model,
          temperature: 0.1,
          max_tokens: 900,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        });

        const rawText = completion.choices[0]?.message?.content || "{}";
        const jsonStr = extractJsonObject(rawText);
        const obj = JSON.parse(jsonStr);

        const rawSelected: unknown[] = Array.isArray(obj.selectedEvidence)
          ? obj.selectedEvidence
          : [];
        const selectedEvidence = Array.from(
          new Set(
            rawSelected.filter(
              (k): k is EvidenceKey =>
                typeof k === "string" && allowedKeys.has(k as EvidenceKey)
            )
          )
        );

        const citedMemories: CitedMemory[] = Array.isArray(obj.citedMemories)
          ? obj.citedMemories
              .filter((m: unknown) => m && typeof m === "object")
              .map((m: Record<string, unknown>) => ({
                text: String(m.text || ""),
                status:
                  m.status === "SUPERSEDED" || m.status === "FRAUD_ALERT"
                    ? m.status
                    : "ACTIVE",
                reason: String(m.reason || ""),
              }))
              .filter((m: CitedMemory) => m.text.length > 0)
          : [];

        return {
          modelUsed: model,
          parsed: {
            selectedEvidence:
              selectedEvidence.length > 0
                ? selectedEvidence
                : ["order_invoice", "delivery_receipt"],
            rebuttalSummary: String(
              obj.rebuttalSummary ||
                "Standard merchant representment submitted with order and delivery confirmation."
            ),
            citedMemories,
            fraudAlert: Boolean(obj.fraudAlert),
            fraudAlertReason: obj.fraudAlertReason
              ? String(obj.fraudAlertReason)
              : undefined,
          },
        };
      } catch (err) {
        lastError = err;
      }
    }
  }

  throw new Error(
    `All Groq models failed after retries: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`
  );
}

export async function runDisputeAgent(params: {
  dispute: DisputeCase;
  bankId: string;
  memoryEnabled: boolean;
  chaseQ4PolicyShift: boolean;
}): Promise<AgentRunResult> {
  const { dispute, bankId, memoryEnabled, chaseQ4PolicyShift } = params;
  const hindsight = getHindsightClient();
  const traces: MemoryTraceEvent[] = [];
  let recalledMemories: RecalledMemoryItem[] = [];

  // 1. RECALL FROM HINDSIGHT (only when Memory is ON)
  if (memoryEnabled) {
    const bankQuery = `${dispute.bank} reason code ${dispute.reasonCode} chargeback rejection requirements policy update evidence`;
    const entityQuery = `friendly fraud dispute history shipping address "${dispute.shippingAddress}" device "${dispute.deviceId}"`;

    const recallStart = Date.now();
    try {
      const [bankRes, entityRes] = await Promise.all([
        hindsight.recall(bankId, bankQuery, { budget: "mid", maxTokens: 1500 }),
        hindsight.recall(bankId, entityQuery, { budget: "mid", maxTokens: 1000 }),
      ]);

      const combined = [
        ...(bankRes.results || []),
        ...(entityRes.results || []),
      ];

      // Deduplicate by text
      const seen = new Set<string>();
      for (const item of combined) {
        const text = item.text?.trim();
        if (text && !seen.has(text)) {
          seen.add(text);
          recalledMemories.push({
            text,
            type: item.type || "memory",
            context: item.context || undefined,
            occurredAt: item.occurred_start || undefined,
          });
        }
      }

      traces.push({
        id: `trace_recall_${Date.now()}`,
        timestamp: new Date().toISOString(),
        operation: "RECALL",
        queryOrSummary: `Recalled ${recalledMemories.length} memories for ${dispute.bank} ${dispute.reasonCode} + entity fingerprint`,
        hitCount: recalledMemories.length,
        latencyMs: Date.now() - recallStart,
        details: recalledMemories.map((m) => `• ${m.text}`).join("\n"),
      });
    } catch (err) {
      traces.push({
        id: `trace_recall_err_${Date.now()}`,
        timestamp: new Date().toISOString(),
        operation: "ERROR",
        queryOrSummary: `Hindsight recall warning: ${
          err instanceof Error ? err.message : String(err)
        }`,
        latencyMs: Date.now() - recallStart,
      });
    }
  } else {
    traces.push({
      id: `trace_skip_${Date.now()}`,
      timestamp: new Date().toISOString(),
      operation: "RECALL_SKIPPED",
      queryOrSummary: "Memory OFF — Running stateless LLM baseline (0 memories recalled)",
      hitCount: 0,
    });
  }

  // Filter evidence visible to the LLM:
  // A stateless agent without memory cannot magically discover a cross-dispute fraud link.
  const visibleEvidence = dispute.availableEvidence.filter(
    (e) => !e.requiresMemoryDiscovery || memoryEnabled
  );
  const allowedKeys = new Set<EvidenceKey>(visibleEvidence.map((e) => e.key));

  // 2. GROQ DEFENSE STRATEGY GENERATION
  const systemPrompt = `You are ChargeGuard AI, an autonomous chargeback representment agent.
Return STRICT JSON only with this exact schema:
{
  "selectedEvidence": ["evidence_key_1", "evidence_key_2"],
  "rebuttalSummary": "2-3 concise sentences explaining the representment strategy and why these exact evidence fields were chosen.",
  "citedMemories": [
    {
      "text": "short quote or summary of the recalled memory",
      "status": "ACTIVE" | "SUPERSEDED" | "FRAUD_ALERT",
      "reason": "why this memory is active, superseded, or a fraud alert"
    }
  ],
  "fraudAlert": true | false,
  "fraudAlertReason": "optional short explanation if repeat friendly-fraudster detected"
}

STRICT DECISION RULES (FOLLOW EXACTLY):
1. Default lightweight representment (when you have NO specific bank rejection memory for this bank + reason code) MUST ONLY select ["order_invoice", "delivery_receipt"]. Do NOT dump all available evidence by default — merchants only attach extra compliance artifacts when historical bank memory proves they are required.
2. When recalled Hindsight memories mention specific missing evidence or requirements for this bank (${dispute.bank}) and reason code (${dispute.reasonCode}), you MUST include those exact required evidence keys (such as "avs_match", "ip_login_log", "three_ds_token", "signed_carrier_pod").
3. TEMPORAL OVERRIDE RULE: If recalled memories for ${dispute.bank} ${dispute.reasonCode} conflict (e.g., an older rejection required AVS+IP, while a NEWER Q4 Policy Update rejection requires 3DS token + signed carrier POD for orders > $1,000), the MOST RECENT policy-update rejection SUPERSEDES the older rule. Mark the older memory as "SUPERSEDED" and the newer memory as "ACTIVE" in citedMemories, and attach ALL evidence required by the active rule.
4. ENTITY FRAUD RULE: Only include "prior_fraud_link" and set "fraudAlert": true if recalled Hindsight memories match this dispute's shipping address or device ID from an earlier confirmed friendly-fraud dispute. Mark that memory as "FRAUD_ALERT".
5. Only select keys from the provided Available Evidence list.`;

  const memoryBlock =
    memoryEnabled && recalledMemories.length > 0
      ? recalledMemories
          .map(
            (m, i) =>
              `[Memory ${i + 1}${m.occurredAt ? ` | ${m.occurredAt}` : ""}] ${m.text}`
          )
          .join("\n")
      : "NONE (No prior memories recalled.)";

  const userPrompt = `INCOMING DISPUTE:
- Dispute ID: ${dispute.id}
- Amount: $${dispute.amount}
- Issuing Bank: ${dispute.bank}
- Reason Code: ${dispute.reasonCode} (${dispute.reasonLabel})
- Customer: ${dispute.customerName} (${dispute.customerEmail})
- Shipping Address: ${dispute.shippingAddress}
- Device Fingerprint: ${dispute.deviceId}
- IP Address: ${dispute.ipAddress}
- Claim: ${dispute.claimStatement}

AVAILABLE EVIDENCE KEYS:
${visibleEvidence.map((e) => `- "${e.key}": ${e.label} (${e.summary})`).join("\n")}

RECALLED HINDSIGHT MEMORIES:
${memoryBlock}`;

  const { parsed, modelUsed } = await callGroqWithFallback(
    systemPrompt,
    userPrompt,
    allowedKeys
  );

  // 3. DETERMINISTIC BANK ADJUDICATION
  const adjudication = evaluateDispute(
    dispute,
    parsed.selectedEvidence,
    chaseQ4PolicyShift
  );

  // 4. RETAIN OUTCOME INTO HINDSIGHT
  // Always retain the bank verdict so Dispute 1's loss teaches Dispute 2,
  // and Dispute 4's policy-drift loss teaches Dispute 5.
  const retainStart = Date.now();
  const nowIso = new Date().toISOString();
  const retainContent =
    adjudication.verdict === "LOST"
      ? `${adjudication.isPolicyShiftRejection ? "SUPERSEDING POLICY UPDATE — " : ""}DISPUTE LOSS LESSON (${nowIso}) | Dispute ${dispute.id} | Bank: ${dispute.bank} | Reason Code: ${dispute.reasonCode} | Amount: $${dispute.amount} | Policy: ${adjudication.policyVersion} | Submitted Evidence: [${parsed.selectedEvidence.join(", ")}] | Bank Rejection Reason: ${adjudication.bankReason} | MANDATORY FIX FOR FUTURE ${dispute.bank} ${dispute.reasonCode} DISPUTES: Always include [${adjudication.checkedRules.map((r) => r.evidenceKey).join(", ")}]${adjudication.isPolicyShiftRejection ? " (SUPERSEDES previous AVS+IP-only Chase 10.4 rule for orders > $1,000)" : ""}.`
      : `DISPUTE WIN RECORD (${nowIso}) | Dispute ${dispute.id} | Bank: ${dispute.bank} | Reason Code: ${dispute.reasonCode} | Amount: $${dispute.amount} | Policy: ${adjudication.policyVersion} | Winning Evidence Packet: [${parsed.selectedEvidence.join(", ")}] | Verdict: WON (+$${dispute.amount} recovered).`;

  try {
    await hindsight.retain(bankId, retainContent, {
      timestamp: nowIso,
      context: `Chargeback verdict for ${dispute.bank} ${dispute.reasonCode}`,
      tags: [
        dispute.bank.toLowerCase(),
        `reason-${dispute.reasonCode}`,
        adjudication.verdict.toLowerCase(),
        ...(adjudication.isPolicyShiftRejection ? ["policy-shift", "supersedes"] : []),
      ],
      async: false,
    });

    traces.push({
      id: `trace_retain_${Date.now()}`,
      timestamp: nowIso,
      operation: "RETAIN",
      queryOrSummary:
        adjudication.verdict === "LOST"
          ? `Retained ${adjudication.isPolicyShiftRejection ? "SUPERSEDING Q4 Policy " : ""}rejection lesson for ${dispute.bank} ${dispute.reasonCode}`
          : `Retained winning packet for ${dispute.bank} ${dispute.reasonCode} (+$${dispute.amount})`,
      latencyMs: Date.now() - retainStart,
      details: retainContent,
    });
  } catch (err) {
    traces.push({
      id: `trace_retain_err_${Date.now()}`,
      timestamp: nowIso,
      operation: "ERROR",
      queryOrSummary: `Hindsight retain error: ${
        err instanceof Error ? err.message : String(err)
      }`,
      latencyMs: Date.now() - retainStart,
    });
  }

  return {
    disputeId: dispute.id,
    bankId,
    memoryEnabled,
    chaseQ4PolicyShift,
    modelUsed,
    selectedEvidence: parsed.selectedEvidence,
    rebuttalSummary: parsed.rebuttalSummary,
    citedMemories: parsed.citedMemories,
    fraudAlert: parsed.fraudAlert,
    fraudAlertReason: parsed.fraudAlertReason,
    recalledMemories,
    adjudication,
    traces,
  };
}
