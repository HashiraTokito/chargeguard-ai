import { HindsightClient } from "@vectorize-io/hindsight-client";
import Groq from "groq-sdk";
import {
  DisputeCase,
  EvidenceKey,
  MAX_PACKET_ARTIFACTS,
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
  operation:
    | "SEED"
    | "RECALL"
    | "RECALL_SKIPPED"
    | "RETAIN"
    | "REFLECT"
    | "MENTAL_MODEL"
    | "TEACH_LIVE"
    | "ERROR";
  queryOrSummary: string;
  hitCount?: number;
  latencyMs?: number;
  details?: string;
}

const ISSUER_PLAYBOOK_MODEL_ID = "issuer-playbook";
const ISSUER_PLAYBOOK_QUERY =
  "Synthesize a concise, bulleted Issuer Evidence Playbook from all stored anonymized dispute outcomes. Group by card issuer and reason code, note exact required artifact sets and order-value thresholds, and explicitly flag older rules superseded by newer policy updates.";

export function getScopedBankIds(sessionBankId: string): {
  issuerBankId: string;
  merchantBankId: string;
} {
  return {
    issuerBankId: `${sessionBankId}-issuer`,
    merchantBankId: `${sessionBankId}-merchant`,
  };
}

export interface AgentProgressEvent {
  stage: "recall" | "strategy" | "adjudicate" | "retain";
  status: "running" | "done";
  message: string;
  latencyMs?: number;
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
    throw new Error(
      "Missing HINDSIGHT_API_KEY. Add it in Vercel Project Settings → Environment Variables (Production) and redeploy, or set it in .env.local."
    );
  }

  return new HindsightClient({ baseUrl, apiKey });
}

function getGroqClient(): Groq {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Missing GROQ_API_KEY. Add it in Vercel Project Settings → Environment Variables (Production) and redeploy, or set it in .env.local."
    );
  }
  return new Groq({ apiKey });
}

/**
 * Initializes two isolated Hindsight banks (shared anonymized issuer playbook bank
 * + private merchant PII/fraud bank), creates the persistent Issuer Playbook Mental Model,
 * and seeds the 3-week-old confirmed friendly-fraud record into the private merchant bank.
 */
export async function seedHistoricalFraudMemory(
  bankId: string
): Promise<MemoryTraceEvent> {
  const client = getHindsightClient();
  const start = Date.now();
  const { issuerBankId, merchantBankId } = getScopedBankIds(bankId);

  await Promise.all([
    client.createBank(issuerBankId, {
      retainMission:
        "Extract anonymized card-issuer representment evidence requirements by bank, reason code, order amount threshold, and effective date. Never store customer PII.",
      reflectMission:
        "Maintain an accurate Issuer Evidence Playbook grouped by card issuer and reason code, flagging older rules superseded by newer policy updates.",
    }),
    client.createBank(merchantBankId, {
      retainExtractionMode: "verbatim",
      retainMission:
        "Preserve exact merchant-private forensic identifiers verbatim: shipping addresses, apartment units, device fingerprints, IP addresses, emails, and confirmed friendly-fraud dispute outcomes.",
      reflectMission:
        "Identify repeat friendly-fraudsters who rotate emails while reusing shipping addresses or device fingerprints.",
    }),
  ]);

  await Promise.all([
    client.retain(merchantBankId, SEED_HISTORICAL_MEMORY.content, {
      timestamp: SEED_HISTORICAL_MEMORY.timestamp,
      context: "Merchant-private historical closed friendly-fraud record",
      tags: ["amex", "reason-c08", "friendly-fraud"],
      async: false,
    }),
    client
      .createMentalModel(
        issuerBankId,
        "Issuer Evidence Playbook",
        ISSUER_PLAYBOOK_QUERY,
        {
          id: ISSUER_PLAYBOOK_MODEL_ID,
          trigger: { refreshAfterConsolidation: true },
        }
      )
      .catch(() => {
        // Ignore if mental model already exists on this bank
      }),
  ]);

  return {
    id: `trace_seed_${Date.now()}`,
    timestamp: new Date().toISOString(),
    operation: "SEED",
    queryOrSummary: `Initialized 2 isolated banks (${issuerBankId} + ${merchantBankId}), Mental Model (${ISSUER_PLAYBOOK_MODEL_ID}), & seeded dp_hist_091`,
    latencyMs: Date.now() - start,
    details: `Private Merchant Bank (${merchantBankId}): ${SEED_HISTORICAL_MEMORY.content}\nShared Issuer Bank (${issuerBankId}): Persistent Mental Model "${ISSUER_PLAYBOOK_MODEL_ID}" armed with refreshAfterConsolidation.`,
  };
}

/**
 * Allows a user or judge to paste ANY raw bank rejection letter live into the shared issuer bank
 * and triggers a background refresh of the persistent Issuer Playbook Mental Model.
 */
export async function teachCustomRejection(
  bankId: string,
  rawBankLetter: string
): Promise<MemoryTraceEvent> {
  const client = getHindsightClient();
  const start = Date.now();
  const nowIso = new Date().toISOString();
  const { issuerBankId } = getScopedBankIds(bankId);

  const lowerLetter = rawBankLetter.toLowerCase();
  const detectedTags = ["live-rejection", "issuer-rule"];
  if (lowerLetter.includes("chase")) detectedTags.push("chase");
  if (lowerLetter.includes("amex") || lowerLetter.includes("american express")) {
    detectedTags.push("amex");
  }
  if (lowerLetter.includes("citi")) detectedTags.push("citi");
  if (lowerLetter.includes("10.4")) detectedTags.push("reason-10.4");
  if (lowerLetter.includes("c08")) detectedTags.push("reason-c08");

  await client.retain(issuerBankId, rawBankLetter.trim(), {
    timestamp: nowIso,
    context: "Live operator-submitted bank rejection letter",
    tags: detectedTags,
    async: false,
  });

  void client
    .refreshMentalModel(issuerBankId, ISSUER_PLAYBOOK_MODEL_ID, { mode: "full" })
    .catch(() => {});

  return {
    id: `trace_teach_${Date.now()}`,
    timestamp: nowIso,
    operation: "TEACH_LIVE",
    queryOrSummary: `Retained live bank rejection into ${issuerBankId} & queued Mental Model refresh`,
    latencyMs: Date.now() - start,
    details: rawBankLetter.trim(),
  };
}

/**
 * Reads and refreshes the persistent Hindsight Mental Model ("issuer-playbook") on the
 * anonymized issuer bank (falling back to reflect() if the async refresh is still running),
 * and appends private merchant fraud-entity intelligence from merchantBankId.
 */
export async function reflectIssuerPlaybook(
  bankId: string
): Promise<{ playbook: string; trace: MemoryTraceEvent }> {
  const client = getHindsightClient();
  const start = Date.now();
  const { issuerBankId, merchantBankId } = getScopedBankIds(bankId);

  let issuerSection = "";
  let usedMentalModel = false;

  try {
    const beforeModel = await client
      .getMentalModel(issuerBankId, ISSUER_PLAYBOOK_MODEL_ID, {
        detail: "content",
      })
      .catch(() => null);
    const prevRefreshedAt = beforeModel?.last_refreshed_at || "";

    await client
      .refreshMentalModel(issuerBankId, ISSUER_PLAYBOOK_MODEL_ID, {
        mode: "full",
      })
      .catch(() => null);

    // Poll briefly (up to 8s) for the async Mental Model refresh to complete
    for (let i = 0; i < 8; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const updated = await client
        .getMentalModel(issuerBankId, ISSUER_PLAYBOOK_MODEL_ID, {
          detail: "content",
        })
        .catch(() => null);
      if (
        updated?.content &&
        updated.content.trim().length > 20 &&
        (updated.last_refreshed_at !== prevRefreshedAt || i === 7)
      ) {
        issuerSection = updated.content.trim();
        usedMentalModel = true;
        break;
      }
    }
  } catch {
    // Fall through to reflect()
  }

  if (!issuerSection) {
    const reflectRes = await client.reflect(
      issuerBankId,
      ISSUER_PLAYBOOK_QUERY,
      { budget: "low" }
    );
    issuerSection =
      reflectRes.text?.trim() ||
      "No issuer rules synthesized yet. Run disputes to build the playbook.";
  }

  const fraudReflect = await client
    .reflect(
      merchantBankId,
      "List any repeat friendly-fraud shipping addresses, device fingerprints, and prior disputed emails stored in this merchant-private bank in 2-4 concise bullets.",
      { budget: "low" }
    )
    .catch(() => null);

  const fraudSection = fraudReflect?.text?.trim()
    ? `\n\n### Private Merchant Fraud Entities (${merchantBankId})\n${fraudReflect.text.trim()}`
    : "";

  const playbook = `### Shared Anonymized Issuer Playbook (${usedMentalModel ? `Mental Model: ${ISSUER_PLAYBOOK_MODEL_ID}` : "reflect()"} — ${issuerBankId})\n${issuerSection}${fraudSection}`;

  return {
    playbook,
    trace: {
      id: `trace_playbook_${Date.now()}`,
      timestamp: new Date().toISOString(),
      operation: usedMentalModel ? "MENTAL_MODEL" : "REFLECT",
      queryOrSummary: usedMentalModel
        ? `Refreshed persistent Hindsight Mental Model (${ISSUER_PLAYBOOK_MODEL_ID}) on ${issuerBankId}`
        : `Synthesized Issuer Playbook via reflect() across ${issuerBankId} + ${merchantBankId}`,
      latencyMs: Date.now() - start,
      details: playbook,
    },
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
  const models: Array<{
    id: string;
    reasoning_effort: "low" | "none";
    max_completion_tokens: number;
  }> = [
    { id: "openai/gpt-oss-120b", reasoning_effort: "low", max_completion_tokens: 3000 },
    { id: "openai/gpt-oss-20b", reasoning_effort: "low", max_completion_tokens: 3000 },
    { id: "qwen/qwen3.8-27b", reasoning_effort: "none", max_completion_tokens: 900 },
  ];

  const attemptErrors: string[] = [];

  for (const { id: model, reasoning_effort, max_completion_tokens } of models) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const completion = await groq.chat.completions.create({
          model,
          temperature: 0.1,
          max_completion_tokens,
          reasoning_effort,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        });

        const rawText = completion.choices[0]?.message?.content || "";
        if (!rawText.trim()) {
          throw new Error(
            `Empty content returned (finish_reason=${completion.choices[0]?.finish_reason ?? "unknown"})`
          );
        }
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
        ).slice(0, MAX_PACKET_ARTIFACTS);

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
                "Merchant representment packet assembled based on cost efficiency and available issuer history."
            ),
            citedMemories,
            fraudAlert: Boolean(obj.fraudAlert),
            fraudAlertReason: obj.fraudAlertReason
              ? String(obj.fraudAlertReason)
              : undefined,
          },
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        attemptErrors.push(`${model} #${attempt}: ${msg}`);
      }
    }
  }

  throw new Error(
    `All Groq models failed after retries: ${attemptErrors.join(" | ")}`
  );
}

export async function runDisputeAgent(params: {
  dispute: DisputeCase;
  bankId: string;
  memoryEnabled: boolean;
  chaseQ4PolicyShift: boolean;
  skipRetain?: boolean;
  onProgress?: (event: AgentProgressEvent) => void;
}): Promise<AgentRunResult> {
  const {
    dispute,
    bankId,
    memoryEnabled,
    chaseQ4PolicyShift,
    skipRetain = false,
    onProgress,
  } = params;
  const hindsight = getHindsightClient();
  const { issuerBankId, merchantBankId } = getScopedBankIds(bankId);
  const traces: MemoryTraceEvent[] = [];
  const recalledMemories: RecalledMemoryItem[] = [];

  const normalizeText = (s: string): string =>
    s
      .toLowerCase()
      .replace(/\bapartment\b/g, "apt")
      .replace(/\bstreet\b/g, "st")
      .replace(/\bavenue\b/g, "ave")
      .replace(/[^a-z0-9\s_]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  const normalizedDevice = dispute.deviceId.toLowerCase().trim();
  const normalizedAddress = normalizeText(dispute.shippingAddress);
  const addressParts = dispute.shippingAddress
    .split(",")
    .map((p) => normalizeText(p))
    .filter((p) => p.length >= 5)
    .slice(0, 2);

  const matchesEntity = (text: string): boolean => {
    const rawLower = text.toLowerCase();
    const norm = normalizeText(text);
    return (
      (normalizedDevice.length > 0 && rawLower.includes(normalizedDevice)) ||
      (normalizedAddress.length > 0 && norm.includes(normalizedAddress)) ||
      addressParts.some((part) => norm.includes(part))
    );
  };

  // 1. TWO-BANK RECALL FROM HINDSIGHT (only when Memory is ON)
  if (memoryEnabled) {
    onProgress?.({
      stage: "recall",
      status: "running",
      message: `Querying ${issuerBankId} (${dispute.bank} ${dispute.reasonCode}) + ${merchantBankId}...`,
    });
    const bankQuery = `${dispute.bank} reason code ${dispute.reasonCode} chargeback denial rejection required evidence policy update`;
    const entityQuery = `friendly fraud dispute history shipping address "${dispute.shippingAddress}" device "${dispute.deviceId}"`;

    const bankTag = dispute.bank.toLowerCase();
    const reasonTag = `reason-${dispute.reasonCode.toLowerCase()}`;

    const recallStart = Date.now();
    try {
      const [bankRes, entityRes] = await Promise.all([
        hindsight.recall(issuerBankId, bankQuery, {
          budget: "mid",
          maxTokens: 900,
          tags: [bankTag, reasonTag],
          tagsMatch: "all_strict",
        }),
        hindsight.recall(merchantBankId, entityQuery, {
          budget: "mid",
          maxTokens: 700,
        }),
      ]);

      // Only attach merchant-bank entity memories when at least one recalled fact
      // matches this dispute's device or shipping address; when matched, keep the full
      // recalled fraud cluster (including the linked "confirmed friendly fraud" verdict fact).
      const entityItems = entityRes.results || [];
      const hasEntityHit = entityItems.some(
        (item) => item.text && matchesEntity(item.text)
      );
      const matchedEntityResults = hasEntityHit ? entityItems : [];

      const combined = [
        ...(bankRes.results || []),
        ...matchedEntityResults,
      ];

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

      const recallLatency = Date.now() - recallStart;
      traces.push({
        id: `trace_recall_${Date.now()}`,
        timestamp: new Date().toISOString(),
        operation: "RECALL",
        queryOrSummary: `Recalled ${recalledMemories.length} memories (${(bankRes.results || []).length} from ${issuerBankId} [${bankTag}+${reasonTag}], ${matchedEntityResults.length} entity matches from ${merchantBankId})`,
        hitCount: recalledMemories.length,
        latencyMs: recallLatency,
        details: recalledMemories.map((m) => `• ${m.text}`).join("\n"),
      });
      onProgress?.({
        stage: "recall",
        status: "done",
        message: `Recalled ${recalledMemories.length} memories (${(bankRes.results || []).length} issuer, ${matchedEntityResults.length} entity)`,
        latencyMs: recallLatency,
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
      onProgress?.({
        stage: "recall",
        status: "done",
        message: "Hindsight recall returned a warning; continuing with available context",
        latencyMs: Date.now() - recallStart,
      });
    }
  } else {
    traces.push({
      id: `trace_skip_${Date.now()}`,
      timestamp: new Date().toISOString(),
      operation: "RECALL_SKIPPED",
      queryOrSummary:
        "Memory OFF — Running stateless LLM baseline (0 memories recalled)",
      hitCount: 0,
    });
    onProgress?.({
      stage: "recall",
      status: "done",
      message: "Skipped (Memory OFF — stateless baseline)",
      latencyMs: 0,
    });
  }

  // Cross-dispute fraud evidence is ONLY discoverable when Hindsight recall
  // actually returned a memory matching this dispute's device or shipping address.
  const matchedFraudMemory = recalledMemories.find((m) =>
    matchesEntity(m.text)
  );

  const visibleEvidence = dispute.availableEvidence
    .filter((e) => !e.requiresMemoryDiscovery || Boolean(matchedFraudMemory))
    .map((e) =>
      e.requiresMemoryDiscovery && matchedFraudMemory
        ? {
            ...e,
            summary: `Recalled Hindsight match: ${matchedFraudMemory.text}`,
          }
        : e
    );
  const allowedKeys = new Set<EvidenceKey>(visibleEvidence.map((e) => e.key));

  // 2. GROQ DEFENSE STRATEGY GENERATION (Genuine Cost + Packet-Cap Economics, Zero Hardcoded Scenarios)
  const systemPrompt = `You are ChargeGuard AI, an autonomous chargeback representment strategist optimizing net recovery.
Return STRICT JSON only with this exact schema:
{
  "selectedEvidence": ["evidence_key_1", "evidence_key_2"],
  "rebuttalSummary": "2-3 concise sentences explaining the representment strategy, cost tradeoff, and any recalled issuer history used.",
  "citedMemories": [
    {
      "text": "short summary of the recalled memory",
      "status": "ACTIVE" | "SUPERSEDED" | "FRAUD_ALERT",
      "reason": "why this memory is active, superseded by a newer verdict, or flags a repeat fraudster"
    }
  ],
  "fraudAlert": true | false,
  "fraudAlertReason": "optional short explanation if repeat friendly-fraudster detected"
}

OPERATING CONSTRAINTS:
1. Packet Cap: Card networks reject packets with more than ${MAX_PACKET_ARTIFACTS} artifacts. Select at most ${MAX_PACKET_ARTIFACTS} keys.
2. Cost Discipline (Strict Default): Paid artifacts ($10–$45 each) incur gateway/carrier fees and multi-day delays. When RECALLED HINDSIGHT MEMORIES is "NONE" (or contains no prior rejection for this issuing bank and reason code), you MUST submit only $0 instant artifacts ("order_invoice" and "delivery_receipt") and MUST NOT spend money on paid pulls.
3. Memory-Driven Escalation (Required Set First): When recalled memories show this card issuer previously denied a similar dispute, read the FULL required evidence set from the newest issuer notice and include EVERY artifact it names FIRST. Never assume $0 "order_invoice" or "delivery_receipt" belong in the packet unless the newest issuer notice requires them or free slots remain under the ${MAX_PACKET_ARTIFACTS}-artifact cap. Do NOT substitute a paid artifact (like Signed Carrier POD) when the issuer only required a free Delivery Receipt.
4. Temporal Recency: When multiple recalled memories for the same issuer and reason code conflict, treat the NEWEST issuer notice (by timestamp) as authoritative ("ACTIVE"), submit its exact required set, and mark the older contradicting rule as "SUPERSEDED".
5. Cross-Dispute Fraud Detection: Only attach "prior_fraud_link" and set "fraudAlert": true when a recalled memory links this dispute's shipping address or device fingerprint to a previous confirmed friendly-fraud case ("FRAUD_ALERT").`;

  const sortedMemories = [...recalledMemories].sort((a, b) =>
    (b.occurredAt || "").localeCompare(a.occurredAt || "")
  );

  const memoryBlock =
    memoryEnabled && sortedMemories.length > 0
      ? sortedMemories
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

AVAILABLE EVIDENCE (with extraction cost & turnaround):
${visibleEvidence
  .map(
    (e) =>
      `- "${e.key}": ${e.label} | Cost: $${e.costUsd} (${e.turnaround}) — ${e.summary}`
  )
  .join("\n")}

RECALLED HINDSIGHT MEMORIES:
${memoryBlock}`;

  onProgress?.({
    stage: "strategy",
    status: "running",
    message: "Generating cost-constrained representment packet via Groq...",
  });
  const strategyStart = Date.now();
  const { parsed, modelUsed } = await callGroqWithFallback(
    systemPrompt,
    userPrompt,
    allowedKeys
  );
  onProgress?.({
    stage: "strategy",
    status: "done",
    message: `${modelUsed} selected ${parsed.selectedEvidence.length} artifacts`,
    latencyMs: Date.now() - strategyStart,
  });

  // 3. DETERMINISTIC BANK ADJUDICATION
  onProgress?.({
    stage: "adjudicate",
    status: "running",
    message: `Evaluating packet against ${dispute.bank} ${dispute.reasonCode} rules...`,
  });
  const adjudication = evaluateDispute(
    dispute,
    parsed.selectedEvidence,
    chaseQ4PolicyShift
  );
  onProgress?.({
    stage: "adjudicate",
    status: "done",
    message: `Verdict: ${adjudication.verdict} (${adjudication.amountDelta >= 0 ? "+" : "-"}$${Math.abs(adjudication.amountDelta).toLocaleString()}, pull cost $${adjudication.evidenceCostUsd})`,
    latencyMs: 1,
  });

  // 4. RETAIN ANONYMIZED ISSUER OUTCOME INTO SHARED ISSUER BANK (zero PII)
  //    and any confirmed repeat-fraud entity link into PRIVATE MERCHANT BANK
  if (!skipRetain) {
    onProgress?.({
      stage: "retain",
      status: "running",
      message: `Retaining anonymized ${dispute.bank} verdict into ${issuerBankId}...`,
    });
    const retainStart = Date.now();
    const nowIso = new Date().toISOString();
    const eventTimestamp = dispute.orderDate
      ? `${dispute.orderDate}T18:00:00Z`
      : nowIso;
    const submittedLabels = parsed.selectedEvidence.map(
      (k) => dispute.availableEvidence.find((e) => e.key === k)?.label ?? k
    );
    const rawBankOutcome = `Issuer Verdict Notice (${dispute.orderDate}): Dispute ${dispute.id} ($${dispute.amount}) with ${dispute.bank} under Reason Code ${dispute.reasonCode}. Merchant submitted ${submittedLabels.join(", ")} (pull cost $${adjudication.evidenceCostUsd}). Verdict: ${adjudication.verdict}. Issuer response: "${adjudication.bankReason}"`;

    try {
      const retainPromises: Promise<unknown>[] = [
        hindsight.retain(issuerBankId, rawBankOutcome, {
          timestamp: eventTimestamp,
          context: `Anonymized issuer adjudication notice for ${dispute.bank} ${dispute.reasonCode}`,
          tags: [
            dispute.bank.toLowerCase(),
            `reason-${dispute.reasonCode.toLowerCase()}`,
            adjudication.verdict.toLowerCase(),
            ...(adjudication.isPolicyShiftRejection ? ["policy-update"] : []),
          ],
          async: false,
        }),
      ];

      if (
        parsed.selectedEvidence.includes("prior_fraud_link") &&
        Boolean(matchedFraudMemory)
      ) {
        const fraudRecord = `Confirmed repeat friendly-fraud dispute (${dispute.orderDate}): Dispute ${dispute.id} with ${dispute.bank} (${dispute.reasonCode}) for $${dispute.amount}. Customer email ${dispute.customerEmail}, shipping address ${dispute.shippingAddress}, device ${dispute.deviceId}. Verdict: ${adjudication.verdict}.`;
        retainPromises.push(
          hindsight.retain(merchantBankId, fraudRecord, {
            timestamp: eventTimestamp,
            context: "Merchant-private repeat friendly-fraud record",
            tags: [
              dispute.bank.toLowerCase(),
              `reason-${dispute.reasonCode.toLowerCase()}`,
              "friendly-fraud",
            ],
            async: false,
          })
        );
      }

      await Promise.all(retainPromises);

      const retainLatency = Date.now() - retainStart;
      traces.push({
        id: `trace_retain_${Date.now()}`,
        timestamp: nowIso,
        operation: "RETAIN",
        queryOrSummary:
          adjudication.verdict === "LOST"
            ? `Retained anonymized ${dispute.bank} ${dispute.reasonCode} denial into ${issuerBankId} (${retainLatency}ms)`
            : `Retained ${dispute.bank} ${dispute.reasonCode} win into ${issuerBankId} (+$${dispute.amount})`,
        latencyMs: retainLatency,
        details: rawBankOutcome,
      });
      onProgress?.({
        stage: "retain",
        status: "done",
        message: `Retained to ${issuerBankId}`,
        latencyMs: retainLatency,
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
      onProgress?.({
        stage: "retain",
        status: "done",
        message: "Retain encountered a warning",
        latencyMs: Date.now() - retainStart,
      });
    }
  }

  // Derive fraudAlert deterministically from selected evidence + recalled entity match
  const derivedFraudAlert =
    parsed.selectedEvidence.includes("prior_fraud_link") &&
    Boolean(matchedFraudMemory);
  const derivedFraudReason = derivedFraudAlert
    ? parsed.fraudAlertReason ||
      `Matched device (${dispute.deviceId}) or shipping address (${dispute.shippingAddress}) in Hindsight memory: ${matchedFraudMemory?.text}`
    : undefined;

  return {
    disputeId: dispute.id,
    bankId,
    memoryEnabled,
    chaseQ4PolicyShift,
    modelUsed,
    selectedEvidence: parsed.selectedEvidence,
    rebuttalSummary: parsed.rebuttalSummary,
    citedMemories: parsed.citedMemories,
    fraudAlert: derivedFraudAlert,
    fraudAlertReason: derivedFraudReason,
    recalledMemories,
    adjudication,
    traces,
  };
}
