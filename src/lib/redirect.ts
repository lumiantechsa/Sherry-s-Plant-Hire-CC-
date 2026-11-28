/** True for the control-flow error thrown by next/navigation redirect(). */
export function isRedirectError(e: unknown) {
  return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT");
}
