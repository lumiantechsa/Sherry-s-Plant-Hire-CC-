import "server-only";
import { z } from "zod";
import { AI_MODEL, openai } from "./openai";

export const extractedCardSchema = z.object({
  customer_name: z.string().nullable(),
  site: z.string().nullable(),
  work_date: z.string().nullable(),
  job_reference: z.string().nullable(),
  operator_name: z.string().nullable(),
  start_time: z.string().nullable(),
  finish_time: z.string().nullable(),
  break_minutes: z.number().nullable(),
  equipment: z.array(
    z.object({
      description: z.string(),
      registration_or_asset: z.string().nullable(),
      meter_start: z.number().nullable(),
      meter_finish: z.number().nullable(),
      hours: z.number().nullable(),
      loads: z.number().nullable(),
    }),
  ),
  charges: z.array(z.object({ type: z.enum(["transport", "labour", "additional"]), description: z.string(), quantity: z.number().nullable() })),
  notes: z.string().nullable(),
  customer_signed: z.boolean(),
  confidence_notes: z.string().nullable(),
});
export type ExtractedCard = z.infer<typeof extractedCardSchema>;

const jsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["customer_name", "site", "work_date", "job_reference", "operator_name", "start_time", "finish_time", "break_minutes", "equipment", "charges", "notes", "customer_signed", "confidence_notes"],
  properties: {
    customer_name: { type: ["string", "null"] },
    site: { type: ["string", "null"] },
    work_date: { type: ["string", "null"], description: "YYYY-MM-DD" },
    job_reference: { type: ["string", "null"], description: "Job number or PO written on the card" },
    operator_name: { type: ["string", "null"] },
    start_time: { type: ["string", "null"], description: "HH:MM 24h" },
    finish_time: { type: ["string", "null"], description: "HH:MM 24h" },
    break_minutes: { type: ["number", "null"] },
    equipment: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["description", "registration_or_asset", "meter_start", "meter_finish", "hours", "loads"],
        properties: {
          description: { type: "string" },
          registration_or_asset: { type: ["string", "null"] },
          meter_start: { type: ["number", "null"] },
          meter_finish: { type: ["number", "null"] },
          hours: { type: ["number", "null"] },
          loads: { type: ["number", "null"] },
        },
      },
    },
    charges: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["type", "description", "quantity"],
        properties: {
          type: { type: "string", enum: ["transport", "labour", "additional"] },
          description: { type: "string" },
          quantity: { type: ["number", "null"] },
        },
      },
    },
    notes: { type: ["string", "null"] },
    customer_signed: { type: "boolean" },
    confidence_notes: { type: ["string", "null"], description: "Anything illegible or uncertain" },
  },
} as const;

/** Reads a photographed / scanned paper job card. The result is always reviewed by staff before saving. */
export async function extractJobCard(base64: string, mime: string): Promise<ExtractedCard> {
  const res = await openai().chat.completions.create({
    model: AI_MODEL,
    temperature: 0,
    max_tokens: 1200,
    response_format: { type: "json_schema", json_schema: { name: "job_card", strict: true, schema: jsonSchema as unknown as Record<string, unknown> } },
    messages: [
      {
        role: "system",
        content:
          "You extract data from photographed paper job cards of a South African plant hire company (TLBs, excavators, tippers, loaders). Read handwriting carefully. Return null for anything missing or illegible — never guess numbers. Dates are usually DD/MM/YYYY; output YYYY-MM-DD.",
      },
      {
        role: "user",
        content: [
          { type: "text", text: "Extract this job card." },
          { type: "image_url", image_url: { url: `data:${mime};base64,${base64}`, detail: "high" } },
        ],
      },
    ],
  });
  const raw = res.choices[0]?.message?.content ?? "{}";
  return extractedCardSchema.parse(JSON.parse(raw));
}
