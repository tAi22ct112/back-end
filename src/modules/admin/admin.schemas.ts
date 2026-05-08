import { IncidentSeverity, IncidentStatus, RescueHotlineType, ShelterStatus, SosSeverity, SosStatus, UserRole } from "@prisma/client";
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

export const adminUsersQuerySchema = z.object({
  role: z.nativeEnum(UserRole).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});

export const adminUserIdParamSchema = z.object({
  id: z.string().cuid()
});

export const updateAdminUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  address: z.string().trim().max(200).optional(),
  bloodType: z.string().trim().max(12).optional(),
  avatarUrl: z.string().url().max(1000).optional(),
  role: z.nativeEnum(UserRole).optional(),
  isVerified: z.boolean().optional()
});

export const adminSosIdParamSchema = z.object({
  id: z.string().cuid()
});

export const adminSosListQuerySchema = z.object({
  status: z.nativeEnum(SosStatus).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});

export const adminAssignSosSchema = z.object({
  rescuerId: z.string().cuid(),
  note: z.string().trim().max(500).optional()
});

export const adminReviewSosSchema = z.object({
  verdict: z.enum(["VALID", "FALSE"]),
  note: z.string().trim().max(500).optional()
});

export const adminBroadcastSchema = z.object({
  audience: z.enum(["ALL", "USER", "RESCUER", "ADMIN"]).default("ALL"),
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(3).max(300)
});

export const adminIncidentIdParamSchema = z.object({
  id: z.string().cuid()
});

export const adminIncidentsQuerySchema = z.object({
  status: z.nativeEnum(IncidentStatus).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});

export const adminIncidentSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(500).optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  severity: z.nativeEnum(IncidentSeverity).optional().default(IncidentSeverity.MEDIUM),
  status: z.nativeEnum(IncidentStatus).optional().default(IncidentStatus.ACTIVE)
});

export const updateAdminIncidentSchema = adminIncidentSchema.partial();

export const adminShelterIdParamSchema = z.object({
  id: z.string().cuid()
});

export const adminSheltersQuerySchema = z.object({
  status: z.nativeEnum(ShelterStatus).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});

export const adminShelterSchema = z.object({
  name: z.string().trim().min(2).max(160),
  address: z.string().trim().min(3).max(200),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  capacity: z.number().int().min(0).optional(),
  availableSlots: z.number().int().min(0).optional(),
  phone: z.string().trim().max(32).optional(),
  status: z.nativeEnum(ShelterStatus).optional().default(ShelterStatus.OPEN)
});

export const updateAdminShelterSchema = adminShelterSchema.partial();

export const hotlineIdParamSchema = z.object({
  id: z.string().cuid()
});

export const listHotlinesQuerySchema = z.object({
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
      return true;
    }),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});

export const createHotlineSchema = z.object({
  regionCode: z.string().min(2).max(32),
  regionName: z.string().min(2).max(120),
  district: z.string().max(120).optional(),
  ward: z.string().max(120).optional(),
  agencyName: z.string().min(2).max(160),
  phone: z.string().min(3).max(32),
  type: z.nativeEnum(RescueHotlineType).optional().default(RescueHotlineType.GENERAL),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  priority: z.number().int().min(1).max(99).optional().default(1),
  isActive: z.boolean().optional().default(true),
  notes: z.string().max(500).optional()
});

export const updateHotlineSchema = createHotlineSchema.partial();
