import { IncidentStatus, RescueHotlineType, ShelterStatus } from "@prisma/client";
import { z } from "zod";

export const mapQuerySchema = z.object({
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(0.1).max(300).optional().default(20)
});

export const sheltersQuerySchema = mapQuerySchema.extend({
  status: z.nativeEnum(ShelterStatus).optional()
});

export const incidentsQuerySchema = mapQuerySchema.extend({
  status: z.nativeEnum(IncidentStatus).optional()
});

export const nearbyUsersQuerySchema = mapQuerySchema;

export const nearbyRescuersQuerySchema = mapQuerySchema;

export const rescueHotlinesQuerySchema = mapQuerySchema.extend({
  regionCode: z.string().max(32).optional(),
  district: z.string().max(120).optional(),
  ward: z.string().max(120).optional(),
  type: z.nativeEnum(RescueHotlineType).optional(),
  includeInactive: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((value) => {
      if (typeof value === "boolean") return value;
      if (typeof value === "string") return value === "true";
      return false;
    })
});
