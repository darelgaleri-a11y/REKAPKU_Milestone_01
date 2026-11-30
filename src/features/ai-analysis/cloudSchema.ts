export type CloudInsight = {
  id: string;
  type: "comparison" | "trend" | "contribution" | "anomaly" | "coverage" | "recommendation";
  title: string;
  summary: string;
  severity: "info" | "watch" | "important";
  recommendation: string;
  limitations: string;
};

export type ValidatedCloudResponse = {
  cloud_run_id: string;
  model_name: string;
  prompt_version: string;
  summary: string;
  insights: CloudInsight[];
};

type ValidationResult<T> = { success: true; data: T } | { success: false; error: Error };
type Schema<T> = {
  parse(input: unknown): T;
  safeParse(input: unknown): ValidationResult<T>;
};

class CloudSchemaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CloudSchemaError";
  }
}

function makeSchema<T>(validator: (input: unknown) => T): Schema<T> {
  return {
    parse: validator,
    safeParse(input) {
      try {
        return { success: true, data: validator(input) };
      } catch (error) {
        return { success: false, error: error instanceof Error ? error : new CloudSchemaError("Invalid cloud response") };
      }
    }
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertStrictKeys(value: Record<string, unknown>, keys: string[]): void {
  if (Object.keys(value).some((key) => !keys.includes(key))) throw new CloudSchemaError("Unrecognized key in cloud response");
}

function assertString(value: unknown, name: string, min: number, max: number): asserts value is string {
  if (typeof value !== "string" || value.length < min || value.length > max) {
    throw new CloudSchemaError(`${name} must be a string between ${min} and ${max} characters`);
  }
}

function assertUuid(value: unknown, name: string): asserts value is string {
  assertString(value, name, 36, 36);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new CloudSchemaError(`${name} must be a UUID`);
  }
}

const insightTypes = ["comparison", "trend", "contribution", "anomaly", "coverage", "recommendation"] as const;
const severities = ["info", "watch", "important"] as const;

function validateInsight(input: unknown): CloudInsight {
  if (!isRecord(input)) throw new CloudSchemaError("Insight must be an object");
  assertStrictKeys(input, ["id", "type", "title", "summary", "severity", "recommendation", "limitations"]);
  assertUuid(input.id, "id");
  if (typeof input.type !== "string" || !insightTypes.includes(input.type as CloudInsight["type"])) throw new CloudSchemaError("Invalid insight type");
  assertString(input.title, "title", 4, 120);
  assertString(input.summary, "summary", 12, 700);
  if (typeof input.severity !== "string" || !severities.includes(input.severity as CloudInsight["severity"])) throw new CloudSchemaError("Invalid severity");
  assertString(input.recommendation, "recommendation", 8, 500);
  assertString(input.limitations, "limitations", 8, 400);
  return input as unknown as CloudInsight;
}

export const cloudInsightSchema = makeSchema(validateInsight);

function validateCloudResponse(input: unknown): ValidatedCloudResponse {
  if (!isRecord(input)) throw new CloudSchemaError("Cloud response must be an object");
  assertStrictKeys(input, ["cloud_run_id", "model_name", "prompt_version", "summary", "insights"]);
  assertUuid(input.cloud_run_id, "cloud_run_id");
  assertString(input.model_name, "model_name", 1, 100);
  assertString(input.prompt_version, "prompt_version", 1, 80);
  assertString(input.summary, "summary", 12, 900);
  if (!Array.isArray(input.insights) || input.insights.length < 1 || input.insights.length > 8) {
    throw new CloudSchemaError("insights must contain between 1 and 8 items");
  }
  const insights = input.insights.map(validateInsight);
  const text = [input.summary, ...insights.flatMap((item) => [item.title, item.summary, item.recommendation, item.limitations])].join(" ");
  if (/\d|Rp\s?\d|%/.test(text)) {
    throw new CloudSchemaError("Penjelasan cloud tidak boleh membuat klaim angka. Gunakan angka dari evidence lokal.");
  }
  return { ...input, insights } as unknown as ValidatedCloudResponse;
}

export const cloudResponseSchema = makeSchema(validateCloudResponse);
