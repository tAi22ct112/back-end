import crypto from "crypto";
import { MeshRelayStatus, UserRole } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/appError";
import { getPagination } from "../../utils/pagination";
import { createSosEvent } from "../sos/sos.service";

type CreateMeshRelayInput = {
  packetId?: string;
  sourceUserId?: string;
  sourcePhone?: string;
  transport: "BLUETOOTH" | "WIFI_DIRECT" | "QR" | "MANUAL";
  hops: number;
  sos: {
    latitude: number;
    longitude: number;
    severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
    message?: string;
    peopleCount?: number;
    injuryStatus?: string;
    imageUrl?: string;
    capturedAt?: Date;
  };
};

type Actor = {
  userId: string;
  role: UserRole;
};

const cleanPhone = (value?: string) => {
  if (!value) return undefined;
  const digits = value.replace(/[^\d+]/g, "");
  return digits || undefined;
};

const resolveSourceUserId = async (input: CreateMeshRelayInput) => {
  if (input.sourceUserId) {
    const source = await prisma.user.findUnique({
      where: { id: input.sourceUserId },
      select: { id: true }
    });
    if (source) return source.id;
  }

  const normalizedPhone = cleanPhone(input.sourcePhone);
  if (!normalizedPhone) return undefined;

  const source = await prisma.user.findUnique({
    where: { phone: normalizedPhone },
    select: { id: true }
  });

  return source?.id;
};

const getErrorMessage = (error: unknown) => {
  if (error instanceof AppError) return error.message;
  if (error instanceof Error) return error.message;
  return "Unknown error";
};

const toRelayPayload = (input: CreateMeshRelayInput) => ({
  ...input,
  sos: {
    ...input.sos,
    capturedAt: input.sos.capturedAt ? input.sos.capturedAt.toISOString() : undefined
  }
});

export const ingestMeshRelayPacket = async (actor: Actor, input: CreateMeshRelayInput, context?: { ip?: string }) => {
  const packetId = input.packetId ?? crypto.randomUUID();

  const existing = await prisma.meshRelayPacket.findUnique({
    where: { packetId },
    include: {
      sosEvent: true,
      sourceUser: {
        select: { id: true, phone: true, fullName: true }
      },
      relayUser: {
        select: { id: true, phone: true, fullName: true }
      }
    }
  });
  if (existing) {
    return {
      duplicate: true,
      packet: existing,
      sosEvent: existing.sosEvent
    };
  }

  const sourceUserId = await resolveSourceUserId(input);
  const sourcePhone = cleanPhone(input.sourcePhone);
  const victimUserId = sourceUserId ?? actor.userId;
  const relayTag = `[MESH:${input.transport}|hops:${input.hops}]`;
  const relayMessageParts = [relayTag, input.sos.message?.trim() ?? ""].filter(Boolean);
  const relayMessage = relayMessageParts.join(" ").trim().slice(0, 500);

  const packet = await prisma.meshRelayPacket.create({
    data: {
      packetId,
      sourceUserId,
      relayUserId: actor.userId,
      sourcePhone,
      transport: input.transport,
      hops: input.hops,
      payload: toRelayPayload(input),
      status: MeshRelayStatus.RECEIVED
    }
  });

  try {
    const sosEvent = await createSosEvent(
      victimUserId,
      {
        latitude: input.sos.latitude,
        longitude: input.sos.longitude,
        severity: input.sos.severity,
        message: relayMessage,
        peopleCount: input.sos.peopleCount,
        injuryStatus: input.sos.injuryStatus,
        imageUrl: input.sos.imageUrl
      },
      {
        ip: context?.ip,
        skipSpamChecks: true,
        spamBypassReason: "MESH_RELAY_TRUSTED_OPERATOR"
      }
    );

    const updatedPacket = await prisma.meshRelayPacket.update({
      where: { id: packet.id },
      data: {
        status: MeshRelayStatus.PROCESSED,
        processedAt: new Date(),
        sosEventId: sosEvent?.id
      },
      include: {
        sosEvent: true,
        sourceUser: {
          select: { id: true, phone: true, fullName: true }
        },
        relayUser: {
          select: { id: true, phone: true, fullName: true }
        }
      }
    });

    return {
      duplicate: false,
      packet: updatedPacket,
      sosEvent
    };
  } catch (error) {
    await prisma.meshRelayPacket.update({
      where: { id: packet.id },
      data: {
        status: MeshRelayStatus.FAILED,
        processedAt: new Date(),
        failureReason: getErrorMessage(error).slice(0, 500)
      }
    });
    throw error;
  }
};

export const listMeshRelayPackets = async (
  actor: Actor,
  query: { status?: MeshRelayStatus; page?: number; limit?: number; mineOnly?: boolean }
) => {
  const pagination = getPagination(query.limit?.toString(), query.page?.toString());
  const mineOnly = actor.role === UserRole.RESCUER || query.mineOnly;

  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(mineOnly ? { relayUserId: actor.userId } : {})
  };

  const [items, total] = await Promise.all([
    prisma.meshRelayPacket.findMany({
      where,
      include: {
        sosEvent: {
          select: {
            id: true,
            status: true,
            severity: true,
            createdAt: true
          }
        },
        sourceUser: {
          select: {
            id: true,
            phone: true,
            fullName: true
          }
        },
        relayUser: {
          select: {
            id: true,
            phone: true,
            fullName: true
          }
        }
      },
      orderBy: {
        receivedAt: "desc"
      },
      skip: pagination.skip,
      take: pagination.limit
    }),
    prisma.meshRelayPacket.count({ where })
  ]);

  return {
    items,
    total,
    page: pagination.page,
    limit: pagination.limit
  };
};
