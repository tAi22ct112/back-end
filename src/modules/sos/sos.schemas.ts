import { SosSeverity, SosStatus } from "@prisma/client";
import { z } from "zod";

export const createSosSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  message: z.string().max(500).optional(),
  peopleCount: z.number().int().min(1).max(500).optional(),
  injuryStatus: z.string().max(200).optional(),
  imageUrl: z.string().url().max(1000).optional(),
  captchaId: z.string().uuid().optional(),
  captchaAnswer: z.string().max(32).optional(),
  severity: z.nativeEnum(SosSeverity).optional().default(SosSeverity.MEDIUM)
});

export const sosIdParamSchema = z.object({
  id: z.string().cuid()
});

export const updateSosStatusSchema = z.object({
  status: z.nativeEnum(SosStatus),
  note: z.string().max(500).optional()
});

export const listSosQuerySchema = z.object({
  status: z.nativeEnum(SosStatus).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(0.1).max(300).optional().default(20),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  mineOnly: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((value) => {
      if (typeof value === "boolean") {
        return value;
      }
      if (typeof value === "string") {
        return value === "true";
      }
      return false;
    })
});
