import type { AccountingProvider } from "./types";
import { csvProvider } from "./csv-provider";

export * from "./types";

/** Registered providers. Add API-based providers here once the package is confirmed. */
const providers: Record<string, AccountingProvider> = {
  [csvProvider.id]: csvProvider,
};

export function getAccountingProvider(id = process.env.ACCOUNTING_PROVIDER || "csv"): AccountingProvider {
  return providers[id] ?? csvProvider;
}

export function listAccountingProviders() {
  return Object.values(providers);
}
