export type SyncDecision = "push" | "pull" | "conflict" | "unchanged";

export function decideTransactionSync(
  localVersion: number,
  localBaseVersion: number,
  remoteVersion: number | null
): SyncDecision {
  if (remoteVersion === null) return "push";
  if (localVersion === localBaseVersion && remoteVersion > localBaseVersion) return "pull";
  if (localVersion === localBaseVersion && remoteVersion === localBaseVersion) return "unchanged";
  if (localVersion > localBaseVersion && remoteVersion === localBaseVersion) return "push";
  if (localVersion > localBaseVersion && remoteVersion > localBaseVersion) return "conflict";
  if (localVersion === remoteVersion && localBaseVersion === remoteVersion) return "unchanged";
  return "conflict";
}


export function countPendingSyncEntities(
  transactions: Array<{ id: string; version?: number; syncBaseVersion?: number }>,
  outbox: Array<{ entityId: string; status: string }>
): number {
  const pending = new Set<string>();
  for (const tx of transactions) {
    if (Number(tx.version ?? 1) > Number(tx.syncBaseVersion ?? 0)) pending.add(tx.id);
  }
  for (const item of outbox) {
    if (["pending", "failed", "conflict", "processing"].includes(item.status)) pending.add(item.entityId);
  }
  return pending.size;
}
