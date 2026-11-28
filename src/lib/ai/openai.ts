import "server-only";
import OpenAI from "openai";

/** AI is optional: features degrade gracefully when no key is configured. */
export function aiConfigured() {
  return Boolean(process.env.OPENAI_API_KEY);
}

export const AI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";

let client: OpenAI | null = null;
export function openai() {
  if (!process.env.OPENAI_API_KEY) throw new Error("OpenAI is not configured");
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 45_000, maxRetries: 1 });
  return client;
}
