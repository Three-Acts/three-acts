/** Only opaque metadata survives a reload. Never put the visitor's answers in browser storage. */
export type RestoreReceipt = {
  id: string;
  count: number;
  digest: string;
  startedAt: string;
  complete: boolean;
};

export function restoreScope(backend: string, workspace?: string, site?: string, form?: string): string {
  return "three-acts:submission-restore:v1:" + JSON.stringify([backend, workspace, site, form]);
}

export async function restoreDigest(input: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(input));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const fallback = new Map<string, RestoreReceipt>();

export function lastRestore(key: string): RestoreReceipt | undefined {
  try {
    const stored = sessionStorage.getItem(key);
    if (!stored) return fallback.get(key);
    const value: RestoreReceipt = JSON.parse(stored);
    if (typeof value?.id === "string" && typeof value.digest === "string" && Number.isInteger(value.count) &&
        typeof value.complete === "boolean" && Number.isFinite(Date.parse(value.startedAt))) return value;
  } catch {
    return fallback.get(key);
  }
}

export function rememberRestore(key: string, receipt?: RestoreReceipt) {
  if (receipt) fallback.set(key, receipt);
  else fallback.delete(key);
  try {
    if (receipt) sessionStorage.setItem(key, JSON.stringify(receipt));
    else sessionStorage.removeItem(key);
  } catch { /* In private browsing the in-memory receipt still survives navigation. */ }
}
