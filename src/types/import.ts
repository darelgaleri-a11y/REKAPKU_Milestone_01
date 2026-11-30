export type ImportStatus = "processing" | "needs_review" | "approved" | "rejected" | "failed";
export type ReviewStatus = "pending" | "approved" | "rejected" | "needs_review";
export type ReportStatus = "reported" | "holiday" | "closed" | "missing";
export type ParsedTransactionType = "income" | "expense";

export type WhatsAppImport = {
  id: string;
  sourceName: string;
  sourceHash: string;
  parserVersion: string;
  status: ImportStatus;
  rawText: string;
  messageCount: number;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
};

export type SourceMessage = {
  id: string;
  importId: string;
  position: number;
  lineStart: number;
  lineEnd: number;
  timestamp: string | null;
  sender: string | null;
  text: string;
  hash: string;
};

export type ImportItem = {
  id: string;
  importId: string;
  sourceMessageId: string;
  sourcePosition: number;
  reportDate: string | null;
  unitId: string | null;
  unitName: string | null;
  transactionType: ParsedTransactionType;
  amount: number | null;
  reportStatus: ReportStatus;
  reviewStatus: ReviewStatus;
  confidence: number;
  duplicateOf: string | null;
  conflict: boolean;
  warnings: string[];
  evidenceText: string;
  description: string;
  createdAt: string;
  updatedAt: string;
};

export type LedgerTransaction = {
  id: string;
  importItemId: string;
  sourceMessageId: string;
  businessUnitId: string;
  reportDate: string;
  transactionType: ParsedTransactionType;
  amount: number;
  description: string;
  createdAt: string;
  source: "whatsapp_import";
  status: "confirmed";
  version?: number;
  syncBaseVersion?: number;
};

export type ParsedPreview = {
  messages: Omit<SourceMessage, "id" | "importId">[];
  items: Omit<ImportItem, "id" | "importId" | "sourceMessageId" | "createdAt" | "updatedAt">[];
  warnings: string[];
};
