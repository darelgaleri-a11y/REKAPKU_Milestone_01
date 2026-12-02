import type { ParsedTransactionType } from "./import";

export type TransactionStatus = "draft" | "confirmed" | "void";
export type TransactionSource = "manual" | "whatsapp_import";
export type AuditAction = "created" | "updated" | "confirmed" | "voided" | "deleted" | "restored" | "period_locked" | "period_unlocked";

export type FinancialTransaction = {
  id: string;
  importItemId: string | null;
  sourceMessageId: string | null;
  businessUnitId: string;
  reportDate: string;
  transactionType: ParsedTransactionType;
  amount: number;
  category: string;
  paymentMethod: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  source: TransactionSource;
  status: TransactionStatus;
  deletedAt: string | null;
  version: number;
  syncBaseVersion?: number;
};

export type AuditLog = {
  id: string;
  entityType: "transaction" | "period_lock";
  entityId: string;
  action: AuditAction;
  beforeData: Record<string, unknown> | null;
  afterData: Record<string, unknown> | null;
  reason: string;
  actor: string;
  createdAt: string;
};

export type PeriodLock = {
  id: string;
  periodStart: string;
  periodEnd: string;
  lockedAt: string;
  lockedBy: string;
  reason: string;
};

export type TransactionInput = {
  businessUnitId: string;
  reportDate: string;
  transactionType: ParsedTransactionType;
  amount: number;
  category?: string;
  paymentMethod?: string;
  description?: string;
};
