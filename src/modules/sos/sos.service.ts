import { NotificationType, SosSeverity, SosStatus, UserRole } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/appError";
import { distanceKm, geohashPrefixesForRadiusSearch } from "../../utils/geo";
import { getPagination } from "../../utils/pagination";
import { getLatestCheckinsByUsers } from "../checkins/checkins.service";
import { createBulkNotifications, sendPushToUsers } from "../notifications/notifications.service";
import { assessSosSpamRisk, createCaptchaChallenge, verifyCaptchaChallenge } from "../security/security.service";

const SYSTEM_ALERT_RADIUS_KM = 20;
const DEFAULT_RESCUE_SPEED_KMH = 35;

const getSosAlertTitle = (severity: SosSeverity) => {
  if (severity === SosSeverity.CRITICAL) return "SOS CRITICAL";
  if (severity === SosSeverity.HIGH) return "SOS khan cap";
  return "Canh bao SOS";
};

const severityPriorityScore = (severity: SosSeverity) => {
  if (severity === SosSeverity.CRITICAL) return 100;
  if (severity === SosSeverity.HIGH) return 70;
  if (severity === SosSeverity.MEDIUM) return 45;
  return 20;
};

export const createSosEvent = async (
  userId: string,
  input: {
    latitude: number;
    longitude: number;
    message?: string;
    severity: SosSeverity;
    peopleCount?: number;
    injuryStatus?: string;
    imageUrl?: string;
    captchaId?: string;
    captchaAnswer?: string;
  },
  context?: {
    ip?: string;
    skipSpamChecks?: boolean;
    spamBypassReason?: string;
  }
) => {
  const skipSpamChecks = context?.skipSpamChecks === true;

  const risk = skipSpamChecks
    ? {
        score: 0,
        reasons: [context?.spamBypassReason ?? "SPAM_CHECK_BYPASSED"],
        requiresCaptcha: false,
        blocked: false
      }
    : await assessSosSpamRisk(
        {
          userId,
          ip: context?.ip
        },
        input
      );

  let captchaVerified = false;
  if (risk.blocked && !skipSpamChecks) {
    throw new AppError("SOS_BLOCKED", 429, {
      reason: "SOS temporarily blocked due to suspicious pattern",
      score: risk.score,
      flags: risk.reasons
    });
  }

  if (risk.requiresCaptcha && !skipSpamChecks) {
    if (!input.captchaId || !input.captchaAnswer) {
      const challenge = createCaptchaChallenge(userId);
      throw new AppError("CAPTCHA_REQUIRED", 429, {
        reason: "Suspicious SOS pattern detected",
        score: risk.score,
        flags: risk.reasons,
        challenge
      });
    }

    const captchaResult = verifyCaptchaChallenge(userId, input.captchaId, input.captchaAnswer);
    if (!captchaResult.ok) {
      const challenge = createCaptchaChallenge(userId);
      throw new AppError("CAPTCHA_REQUIRED", 429, {
        reason: captchaResult.reason ?? "Invalid captcha",
        score: risk.score,
        flags: risk.reasons,
        challenge
      });
    }

    captchaVerified = true;
  }

  if (skipSpamChecks) {
    captchaVerified = true;
  }

  const event = await prisma.$transaction(async (tx) => {
    const created = await tx.sosEvent.create({
      data: {
        userId,
        latitude: input.latitude,
        longitude: input.longitude,
        message: input.message,
        peopleCount: input.peopleCount,
        injuryStatus: input.injuryStatus,
        imageUrl: input.imageUrl,
        spamScore: risk.score,
        spamFlags: risk.reasons,
        captchaVerified,
        severity: input.severity
      }
    });

    await tx.sosUpdate.create({
      data: {
        sosEventId: created.id,
        updatedById: userId,
        status: SosStatus.OPEN,
        note: "SOS created"
      }
    });

    return created;
  });

  const [latestCheckins, rescuers] = await Promise.all([
    getLatestCheckinsByUsers({
      geohashPrefixes: geohashPrefixesForRadiusSearch(input.latitude, input.longitude, SYSTEM_ALERT_RADIUS_KM),
      limit: 5000
    }),
    prisma.user.findMany({
      where: {
        role: {
          in: [UserRole.RESCUER, UserRole.ADMIN]
        }
      },
      select: { id: true }
    })
  ]);

  const nearbyUsers = latestCheckins
    .filter((checkin) => checkin.userId !== userId)
    .filter(
      (checkin) =>
        distanceKm(input.latitude, input.longitude, checkin.latitude, checkin.longitude) <= SYSTEM_ALERT_RADIUS_KM
    )
    .map((checkin) => checkin.userId);

  const recipients = Array.from(new Set([...nearbyUsers, ...rescuers.map((x) => x.id)])).filter((id) => id !== userId);

  const title = getSosAlertTitle(input.severity);
  const body = input.message ?? "Co nguoi can cuu ho gan khu vuc cua ban.";

  await createBulkNotifications({
    userIds: recipients,
    title,
    body,
    type: NotificationType.SOS_ALERT,
    data: {
      sosEventId: event.id,
      severity: input.severity,
      latitude: input.latitude,
      longitude: input.longitude,
      peopleCount: input.peopleCount,
      injuryStatus: input.injuryStatus
    }
  });

  await sendPushToUsers(recipients, title, body);

  return prisma.sosEvent.findUnique({
    where: { id: event.id },
    include: {
      updates: {
        orderBy: { createdAt: "asc" }
      }
    }
  });
};

const estimateEtaMinutes = (distance: number) => {
  if (!Number.isFinite(distance) || distance <= 0) return 1;
  return Math.max(1, Math.ceil((distance / DEFAULT_RESCUE_SPEED_KMH) * 60));
};

export const getSosTracking = async (
  actor: { userId: string; role: UserRole },
  sosEventId: string
) => {
  const event = await prisma.sosEvent.findUnique({
    where: { id: sosEventId },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          phone: true
        }
      },
      assignedRescuer: {
        select: {
          id: true,
          fullName: true,
          phone: true,
          role: true
        }
      }
    }
  });

  if (!event) {
    throw new AppError("SOS event not found", 404);
  }

  const isOwner = event.userId === actor.userId;
  const isRescueRole = actor.role === UserRole.RESCUER || actor.role === UserRole.ADMIN;
  if (!isOwner && !isRescueRole) {
    throw new AppError("Forbidden", 403);
  }

  if (!event.assignedRescuerId) {
    return {
      sosEventId: event.id,
      status: event.status,
      assigned: false,
      message: "Chua co doi cuu ho nhan nhiem vu"
    };
  }

  const latestRescuerCheckin = await prisma.checkin.findFirst({
    where: {
      userId: event.assignedRescuerId
    },
    orderBy: {
      createdAt: "desc"
    },
    select: {
      latitude: true,
      longitude: true,
      createdAt: true
    }
  });

  if (!latestRescuerCheckin) {
    return {
      sosEventId: event.id,
      status: event.status,
      assigned: true,
      rescuer: event.assignedRescuer,
      message: "Doi cuu ho da nhan, dang cap nhat vi tri..."
    };
  }

  const distanceToVictimKm = distanceKm(
    latestRescuerCheckin.latitude,
    latestRescuerCheckin.longitude,
    event.latitude,
    event.longitude
  );

  return {
    sosEventId: event.id,
    status: event.status,
    assigned: true,
    victim: event.user,
    rescuer: event.assignedRescuer,
    rescuerLocation: {
      latitude: latestRescuerCheckin.latitude,
      longitude: latestRescuerCheckin.longitude,
      updatedAt: latestRescuerCheckin.createdAt
    },
    distanceToVictimKm,
    etaMinutes: estimateEtaMinutes(distanceToVictimKm)
  };
};

export const getSosEventById = async (actor: { userId: string; role: UserRole }, sosEventId: string) => {
  const event = await prisma.sosEvent.findUnique({
    where: { id: sosEventId },
    include: {
      updates: {
        orderBy: { createdAt: "asc" }
      },
      user: {
        select: {
          id: true,
          fullName: true,
          phone: true
        }
      },
      assignedRescuer: {
        select: {
          id: true,
          fullName: true,
          phone: true
        }
      }
    }
  });

  if (!event) {
    throw new AppError("SOS event not found", 404);
  }

  if (actor.role === UserRole.USER && event.userId !== actor.userId) {
    throw new AppError("Forbidden", 403);
  }

  return event;
};

export const listSosEvents = async (
  actor: { userId: string; role: UserRole },
  query: {
    status?: SosStatus;
    latitude?: number;
    longitude?: number;
    radiusKm?: number;
    page?: number;
    limit?: number;
    mineOnly?: boolean;
  }
) => {
  const limit = query.limit ?? 20;
  const page = query.page ?? 1;
  const skip = (page - 1) * limit;

  const whereClause = {
    ...(query.status ? { status: query.status } : {}),
    ...(actor.role === UserRole.USER || query.mineOnly ? { userId: actor.userId } : {})
  };

  const [rows, total] = await Promise.all([
    prisma.sosEvent.findMany({
      where: whereClause,
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            phone: true
          }
        },
        assignedRescuer: {
          select: {
            id: true,
            fullName: true,
            phone: true
          }
        }
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit
    }),
    prisma.sosEvent.count({ where: whereClause })
  ]);

  const filteredRows =
    query.latitude !== undefined && query.longitude !== undefined
      ? rows.filter(
          (row) =>
            distanceKm(query.latitude!, query.longitude!, row.latitude, row.longitude) <= (query.radiusKm ?? 20)
        )
      : rows;

  return {
    items: filteredRows,
    total,
    page,
    limit
  };
};

export const listNearbySosEvents = async (
  actor: { userId: string; role: UserRole },
  query: {
    latitude: number;
    longitude: number;
    radiusKm: number;
    status?: SosStatus;
    page?: number;
    limit?: number;
  }
) => {
  if (actor.role === UserRole.USER) {
    throw new AppError("Only rescuer/admin can view nearby SOS list", 403);
  }

  const pagination = getPagination(query.limit?.toString(), query.page?.toString());

  const rows = await prisma.sosEvent.findMany({
    where: {
      ...(query.status ? { status: query.status } : {})
    },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          phone: true
        }
      }
    },
    orderBy: { createdAt: "desc" },
    skip: pagination.skip,
    take: pagination.limit
  });

  const items = rows
    .map((row) => {
      const distanceToEventKm = distanceKm(query.latitude, query.longitude, row.latitude, row.longitude);
      const peopleBonus = row.peopleCount ? Math.min(20, row.peopleCount * 2) : 0;
      const injuryBonus = row.injuryStatus ? 10 : 0;
      const distancePenalty = Math.min(20, distanceToEventKm);
      const priorityScore = severityPriorityScore(row.severity) + peopleBonus + injuryBonus - distancePenalty;

      return {
        ...row,
        distanceToEventKm,
        priorityScore,
        etaMinutes: estimateEtaMinutes(distanceToEventKm)
      };
    })
    .filter((row) => row.distanceToEventKm <= query.radiusKm)
    .sort((a, b) => {
      if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
      if (a.distanceToEventKm !== b.distanceToEventKm) return a.distanceToEventKm - b.distanceToEventKm;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });

  return {
    items,
    page: pagination.page,
    limit: pagination.limit,
    total: items.length
  };
};

export const updateSosStatus = async (
  actor: { userId: string; role: UserRole },
  sosEventId: string,
  input: { status: SosStatus; note?: string }
) => {
  const event = await prisma.sosEvent.findUnique({
    where: { id: sosEventId }
  });
  if (!event) {
    throw new AppError("SOS event not found", 404);
  }

  const isOwner = event.userId === actor.userId;
  const isRescuer = actor.role === UserRole.RESCUER || actor.role === UserRole.ADMIN;
  if (!isOwner && !isRescuer) {
    throw new AppError("Forbidden", 403);
  }

  if (isOwner && !isRescuer) {
    if (input.status !== SosStatus.CANCELLED && input.status !== SosStatus.RESOLVED) {
      throw new AppError("Owner can only set status to CANCELLED or RESOLVED", 403);
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const data: {
      status: SosStatus;
      resolvedAt?: Date | null;
      assignedRescuerId?: string;
    } = {
      status: input.status
    };

    if (input.status === SosStatus.RESOLVED || input.status === SosStatus.CANCELLED) {
      data.resolvedAt = new Date();
    } else {
      data.resolvedAt = null;
    }

    if (input.status === SosStatus.IN_PROGRESS && isRescuer) {
      data.assignedRescuerId = actor.userId;
    }

    const updatedEvent = await tx.sosEvent.update({
      where: { id: sosEventId },
      data
    });

    await tx.sosUpdate.create({
      data: {
        sosEventId,
        updatedById: actor.userId,
        status: input.status,
        note: input.note
      }
    });

    return updatedEvent;
  });

  if (actor.userId !== event.userId) {
    await createBulkNotifications({
      userIds: [event.userId],
      title: "Cap nhat SOS",
      body: `Trang thai SOS da chuyen sang ${input.status}`,
      type: NotificationType.SOS_ALERT,
      data: { sosEventId, status: input.status }
    });
  }

  return prisma.sosEvent.findUnique({
    where: { id: updated.id },
    include: {
      updates: {
        orderBy: { createdAt: "asc" }
      }
    }
  });
};
