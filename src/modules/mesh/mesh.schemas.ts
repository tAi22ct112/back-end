import { MeshRelayStatus, MeshTransport, SosSeverity } from "@prisma/client";
import { z } from "zod";

const toBoolean = (value: unknown) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value === "true";
  return false;
};

export const createMeshRelaySchema = z.object({
  packetId: z.string().uuid().optional(),
  sourceUserId: z.string().cuid().optional(),
  sourcePhone: z
    .string()
    .min(8)
    .max(20)
    .regex(/^[0-9+\-\s().]+$/)
    .optional(),
  transport: z.nativeEnum(MeshTransport).optional().default(MeshTransport.MANUAL),
  hops: z.number().int().min(0).max(20).optional().default(1),
  sos: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    severity: z.nativeEnum(SosSeverity).optional().default(SosSeverity.HIGH),
    message: z.string().max(500).optional(),
    peopleCount: z.number().int().min(1).max(500).optional(),
    injuryStatus: z.string().max(200).optional(),
    imageUrl: z.string().url().max(1000).optional(),
    capturedAt: z.coerce.date().optional()
  })
});

export const listMeshRelayQuerySchema = z.object({
  status: z.nativeEnum(MeshRelayStatus).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  mineOnly: z.any().optional().transform(toBoolean)
});
