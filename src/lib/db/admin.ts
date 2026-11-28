import "server-only";
import { buildClient } from "./client";

/**
 * Privileged client for user administration only (create / disable users,
 * change roles). Business data must go through createClient() so that
 * row-level security applies.
 */
export function createAdminClient() {
  return buildClient({ cookies: null, service: true });
}
