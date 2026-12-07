import { z } from 'zod';

export const identifySchema = z
  .object({
    common_name: z.string().optional(),
    scientific_name: z.string().optional(),
    description: z.string().optional(),
    care_summary: z.union([z.string(), z.record(z.string(), z.unknown())]).optional(),
  })
  .passthrough();
export type Identification = z.infer<typeof identifySchema>;

export const diagnosisSchema = z.object({
  primary_issue: z.string(),
  severity: z.string(),
  confidence: z.string().optional(),
  reasoning_summary: z.string(),
  recommended_actions: z.array(z.string()),
  symptoms: z.array(z.string()),
  follow_up_days: z.number().optional(),
});

export const diagnoseResponseSchema = z.object({
  diagnosis: diagnosisSchema,
  persisted: z.boolean(),
  session_id: z.string().optional(),
  outcome_id: z.string().optional(),
  log_ids: z.array(z.string()).optional(),
  task_id: z.string().nullable().optional(),
});
export type DiagnoseResponse = z.infer<typeof diagnoseResponseSchema>;

export const recentDiagnosesSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      plant_id: z.string().nullable(),
      primary_issue: z.string(),
      severity: z.string(),
      event_at: z.string(),
    }),
  ),
});
export type RecentDiagnosis = z.infer<typeof recentDiagnosesSchema>['items'][number];
