import { IncidentStatus, ShelterStatus } from "@prisma/client";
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
