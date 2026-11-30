import { describe, expect, it } from "vitest";
import { cloudResponseSchema } from "./cloudSchema";

const valid = {
  cloud_run_id: "3b241101-e2bb-4255-8caf-4136c566a962",
  model_name: "test-model", prompt_version: "test-v1",
  summary: "Pola pendapatan menunjukkan perubahan yang perlu ditinjau bersama kelengkapan laporan.",
  insights: [{
    id: "3b241101-e2bb-4255-8caf-4136c566a963",
    type: "trend", title: "Perubahan pola perlu diperiksa",
    summary: "Pola antarhari terlihat tidak merata dan perlu dibandingkan dengan aktivitas operasional.",
    severity: "watch",
    recommendation: "Periksa kelengkapan pencatatan pada hari dengan aktivitas berbeda.",
    limitations: "Pola ini tidak cukup untuk menyimpulkan penyebab perubahan."
  }]
};

describe("cloud AI response schema", () => {
  it("accepts qualitative, evidence-linked response shape", () => {
    expect(cloudResponseSchema.safeParse(valid).success).toBe(true);
  });
  it("rejects numeric claims in generated text", () => {
    const bad = structuredClone(valid);
    bad.insights[0].summary = "Pendapatan naik 15% dibanding periode sebelumnya.";
    expect(cloudResponseSchema.safeParse(bad).success).toBe(false);
  });
  it("rejects unexpected response fields", () => {
    const bad = { ...valid, raw_chat: "do not send this" };
    expect(cloudResponseSchema.safeParse(bad).success).toBe(false);
  });
});
