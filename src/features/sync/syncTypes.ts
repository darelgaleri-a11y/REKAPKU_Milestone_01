export type SyncEntityType = "transaction" | "business_unit" | "period_lock";
export type SyncOutboxStatus = "pending" | "processing" | "synced" | "conflict" | "failed";
export type SyncConflictStatus = "open" | "resolved_local" | "resolved_remote";

export type SyncOutboxItem = {
  id: string;
  entityType: SyncEntityType;
  entityId: string;
  operation: "upsert";
  baseVersion: number;
  payload: Record<string, unknown>;
  status: SyncOutboxStatus;
  attempts: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SyncConflict = {
  id: string;
  entityType: SyncEntityType;
  entityId: string;
  localData: Record<string, unknown>;
  remoteData: Record<string, unknown>;
  baseVersion: number;
  remoteVersion: number;
  detectedAt: string;
  status: SyncConflictStatus;
};

export type SyncSummary = {
  pushed: number;
  pulled: number;
  conflicts: number;
  failed: number;
  pending: number;
  lastSyncedAt: string;
};

export type DeviceSession = {
  id: string;
  user_id: string;
  device_label: string | null;
  last_seen_at: string | null;
  revoked_at: string | null;
  created_at: string;
};
