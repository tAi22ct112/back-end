import { CheckinStatus } from "@prisma/client";
import { z } from "zod";

export const createCheckinSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  locationAccuracyMeters: z.number().min(0).max(5000).optional(),
  status: z.nativeEnum(CheckinStatus).optional().default(CheckinStatus.SAFE),
  note: z.string().max(500).optional(),
  syncedFromDevice: z.string().max(120).optional()
});

export const listCheckinsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  page: z.coerce.number().int().min(1).optional().default(1)
});

export const syncCheckinsQuerySchema = z.object({
  since: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional().default(100)
});
