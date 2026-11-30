import { z } from "zod";

export const cloudInsightSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(["comparison", "trend", "contribution", "anomaly", "coverage", "recommendation"]),
  title: z.string().min(4).max(120),
  summary: z.string().min(12).max(700),
  severity: z.enum(["info", "watch", "important"]),
  recommendation: z.string().min(8).max(500),
  limitations: z.string().min(8).max(400)
}).strict();

export const cloudResponseSchema = z.object({
  cloud_run_id: z.string().uuid(),
  model_name: z.string().min(1).max(100),
  prompt_version: z.string().min(1).max(80),
  summary: z.string().min(12).max(900),
  insights: z.array(cloudInsightSchema).min(1).max(8)
}).strict().superRefine((value, ctx) => {
  const text = [value.summary, ...value.insights.flatMap((item) => [item.title, item.summary, item.recommendation, item.limitations])].join(" ");
  if (/\d|Rp\s?\d|%/.test(text)) ctx.addIssue({ code: "custom", message: "Penjelasan cloud tidak boleh membuat klaim angka. Gunakan angka dari evidence lokal." });
});

export type ValidatedCloudResponse = z.infer<typeof cloudResponseSchema>;
