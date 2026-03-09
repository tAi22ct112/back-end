import { z } from "zod";

export const dashboardQuerySchema = z.object({
  hours: z.coerce.number().int().min(1).max(24 * 14).optional().default(24),
  bucketMinutes: z.coerce.number().int().min(5).max(180).optional().default(30)
});

export const suspiciousSosQuerySchema = z.object({
  minSpamScore: z.coerce.number().min(0).max(200).optional().default(45),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});
