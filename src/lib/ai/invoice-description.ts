import "server-only";
import { AI_MODEL, aiConfigured, openai } from "./openai";
import { describeWork } from "@/lib/billing/calculate";
import type { BillingEquipment, BillingJob, BillingResult } from "@/lib/billing/types";

/**
 * Suggests a professional one-sentence invoice description from job-card facts.
 * Always returned as a suggestion — the user must accept it.
 */
export async function suggestInvoiceDescription(input: {
  job: BillingJob;
  equipment: BillingEquipment[];
  result: BillingResult;
  workDescription: string | null;
  useAi: boolean;
}): Promise<{ text: string; source: "ai" | "template" }> {
  const template = describeWork(input.job, input.equipment, input.result);
  if (!input.useAi || !aiConfigured()) return { text: template, source: "template" };

  const facts = {
    hire_type: input.job.hireType,
    site: input.job.siteName,
    work: input.workDescription,
    equipment: input.equipment.map((e) => `${e.name} (${e.rateType})`),
    operating_hours: input.result.totalEquipmentHours,
    days_worked: input.result.daysWorked,
    period: [input.result.periodStart, input.result.periodEnd],
    charges: input.result.lines.filter((l) => l.lineType !== "equipment").map((l) => l.description),
  };
  try {
    const res = await openai().chat.completions.create({
      model: AI_MODEL,
      temperature: 0.2,
      max_tokens: 120,
      messages: [
        {
          role: "system",
          content:
            "You write invoice descriptions for a South African plant hire company. Write ONE concise, professional sentence (max 35 words) in British English describing the hire. Use only the facts given; never invent amounts, dates or equipment. No quotation marks.",
        },
        { role: "user", content: JSON.stringify(facts) },
      ],
    });
    const text = res.choices[0]?.message?.content?.trim().replace(/^["']|["']$/g, "");
    if (!text) return { text: template, source: "template" };
    return { text: text.slice(0, 500), source: "ai" };
  } catch (e) {
    console.error("[ai] description failed", e);
    return { text: template, source: "template" };
  }
}
