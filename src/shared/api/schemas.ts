import { z } from 'zod';

/**
 * Runtime contracts for every backend DTO. The backend publishes no OpenAPI
 * document, so these are hand-derived from the Spring DTO records and verified
 * against live responses; zod enforces them at the boundary.
 *
 * Jackson is configured with non_null inclusion — any nullable field may be
 * absent entirely, hence the `.nullish()` + default handling.
 */

export const severitySchema = z.enum(['LOW', 'MEDIUM', 'HIGH']);
export type Severity = z.infer<typeof severitySchema>;

export const roleNameSchema = z.enum(['viewer', 'operator', 'admin']);
export type RoleName = z.infer<typeof roleNameSchema>;

export const authResponseSchema = z.object({
  token: z.string(),
  username: z.string(),
  email: z.string(),
  // tolerate unknown roles rather than locking the UI out
  role: z.string(),
  expiresAt: z.string(),
});
export type AuthResponse = z.infer<typeof authResponseSchema>;

export const sensorSchema = z.object({
  sensorId: z.number(),
  sensorType: z.string(),
  channelName: z.string(),
  location: z.string().nullish(),
  axis: z.string().nullish(),
  samplingFreqHz: z.number(),
  windowGroup: z.string(),
  windowSeconds: z.number(),
  featureCount: z.number(),
});
export type Sensor = z.infer<typeof sensorSchema>;

export const featureVectorSchema = z.object({
  time: z.string(),
  scenarioLabel: z.string().nullish(),
  features: z.array(z.number()).nullish(),
});
export type FeatureVector = z.infer<typeof featureVectorSchema>;

export const anomalyResultSchema = z.object({
  time: z.string(),
  reconstructionError: z.number(),
  threshold: z.number(),
  /** Java record field `boolean anomaly` serializes as `anomaly`. */
  anomaly: z.boolean(),
  modelVersion: z.string().nullish(),
});
export type AnomalyResult = z.infer<typeof anomalyResultSchema>;

export const anomalyLogSchema = z.object({
  logId: z.number(),
  time: z.string(),
  reconstructionError: z.number(),
  threshold: z.number(),
  severity: severitySchema,
  createdAt: z.string(),
});
export type AnomalyLog = z.infer<typeof anomalyLogSchema>;

export const anomalySummarySchema = z.object({
  severity: severitySchema,
  totalCount: z.number(),
  avgScore: z.number(),
  maxScore: z.number(),
});
export type AnomalySummary = z.infer<typeof anomalySummarySchema>;

export const modelStatsSchema = z.object({
  totalInferences: z.number(),
  anomalyCount: z.number(),
  normalCount: z.number(),
  avgError: z.number(),
  maxError: z.number(),
  anomalyRate: z.number(),
});
export type ModelStats = z.infer<typeof modelStatsSchema>;

export const dashboardSummarySchema = z.object({
  anomalySummaries: z.array(anomalySummarySchema),
  modelStats: modelStatsSchema,
});
export type DashboardSummary = z.infer<typeof dashboardSummarySchema>;

export const userSchema = z.object({
  userId: z.number(),
  username: z.string(),
  email: z.string(),
  roleName: z.string(),
  active: z.boolean(),
  createdAt: z.string(),
  lastLogin: z.string().nullish(),
});
export type User = z.infer<typeof userSchema>;

export const healthSchema = z.object({
  status: z.string(),
  groups: z.array(z.string()).nullish(),
});
export type Health = z.infer<typeof healthSchema>;
