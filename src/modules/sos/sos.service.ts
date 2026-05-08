import { IncidentStatus, NotificationType, SosSeverity, SosStatus, UserRole } from "@prisma/client";
import { env } from "../../config/env";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/appError";
import { distanceKm, geohashPrefixesForRadiusSearch } from "../../utils/geo";
import { getPagination } from "../../utils/pagination";
import { getLatestCheckinsByUsers } from "../checkins/checkins.service";
import { createBulkNotifications, sendPushToUsers } from "../notifications/notifications.service";
import { assessSosSpamRisk } from "../security/security.service";

const SYSTEM_ALERT_RADIUS_KM = 20;
const DEFAULT_RESCUE_SPEED_KMH = 35;
const ACTIVE_SOS_STATUSES: SosStatus[] = [SosStatus.OPEN, SosStatus.IN_PROGRESS];
const MAX_LOCATION_ACCURACY_FOR_DEDUP_METERS = 80;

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

const normalizeLocationAccuracyMeters = (value?: number | null) => {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_LOCATION_ACCURACY_FOR_DEDUP_METERS, Number(value)));
};

const resolveEffectiveDedupeRadiusMeters = (currentAccuracyMeters?: number | null, existingAccuracyMeters?: number | null) => {
  const combinedAccuracyMeters =
    normalizeLocationAccuracyMeters(currentAccuracyMeters) + normalizeLocationAccuracyMeters(existingAccuracyMeters);

  return Math.max(env.SOS_DEDUP_RADIUS_METERS, Math.round(combinedAccuracyMeters));
};

export const createSosEvent = async (
  userId: string,
  input: {
    latitude: number;
    longitude: number;
    locationAccuracyMeters?: number;
    message?: string;
    severity: SosSeverity;
    peopleCount?: number;
    injuryStatus?: string;
    imageUrl?: string;
    videoUrl?: string;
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
  const captchaVerified = true;

  const dedupCandidates = await prisma.sosEvent.findMany({
    where: {
      userId,
      status: {
        in: ACTIVE_SOS_STATUSES
      }
    },
    orderBy: {
      createdAt: "desc"
    },
    take: 15,
      select: {
        id: true,
        status: true,
        latitude: true,
        longitude: true,
        locationAccuracyMeters: true,
        severity: true,
        message: true,
      peopleCount: true,
      injuryStatus: true,
      imageUrl: true,
      videoUrl: true
    }
  });

  const dedupTarget = dedupCandidates.find((candidate) => {
    const duplicateDistanceMeters = distanceKm(input.latitude, input.longitude, candidate.latitude, candidate.longitude) * 1000;
    const effectiveRadiusMeters = resolveEffectiveDedupeRadiusMeters(
      input.locationAccuracyMeters,
      candidate.locationAccuracyMeters
    );
    return duplicateDistanceMeters <= effectiveRadiusMeters;
  });

  if (dedupTarget) {
    const duplicateDistanceMeters = Math.round(
      distanceKm(input.latitude, input.longitude, dedupTarget.latitude, dedupTarget.longitude) * 1000
    );
    const effectiveRadiusMeters = resolveEffectiveDedupeRadiusMeters(
      input.locationAccuracyMeters,
      dedupTarget.locationAccuracyMeters
    );

    throw new AppError("Ban da gui SOS trong vung sai so vi tri hien tai. Vui long cho doi cuu ho tiep can.", 429, {
      code: "SOS_DUPLICATE_NEARBY",
      radiusMeters: effectiveRadiusMeters,
      distanceMeters: duplicateDistanceMeters,
      currentAccuracyMeters: normalizeLocationAccuracyMeters(input.locationAccuracyMeters),
      existingAccuracyMeters: normalizeLocationAccuracyMeters(dedupTarget.locationAccuracyMeters),
      existingSosId: dedupTarget.id
    });
  }

  const latestActiveTarget = dedupCandidates[0];
  if (latestActiveTarget) {
    const activeDistanceMeters = Math.round(
      distanceKm(input.latitude, input.longitude, latestActiveTarget.latitude, latestActiveTarget.longitude) * 1000
    );

    throw new AppError("Ban dang co SOS dang hoat dong. Doi cuu ho se xac nhan tat SOS sau khi giai cuu.", 409, {
      code: "SOS_ALREADY_ACTIVE",
      existingSosId: latestActiveTarget.id,
      distanceMeters: activeDistanceMeters
    });
  }

  const event = await prisma.$transaction(async (tx) => {
    const created = await tx.sosEvent.create({
      data: {
        userId,
        latitude: input.latitude,
        longitude: input.longitude,
        locationAccuracyMeters: input.locationAccuracyMeters,
        message: input.message,
        peopleCount: input.peopleCount,
        injuryStatus: input.injuryStatus,
        imageUrl: input.imageUrl,
        videoUrl: input.videoUrl,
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
        severity: event.severity,
        latitude: input.latitude,
        longitude: input.longitude,
        locationAccuracyMeters: input.locationAccuracyMeters,
        peopleCount: input.peopleCount,
      injuryStatus: input.injuryStatus,
      deduplicated: false
    }
  });

  await sendPushToUsers(recipients, title, body);

  const finalEvent = await prisma.sosEvent.findUnique({
    where: { id: event.id },
    include: {
      updates: {
        orderBy: { createdAt: "asc" }
      }
    }
  });

  if (!finalEvent) {
    throw new AppError("SOS event not found after save", 500);
  }

  return {
    ...finalEvent,
    deduplicated: false
  };
};

const estimateEtaMinutes = (distance: number) => {
  if (!Number.isFinite(distance) || distance <= 0) return 1;
  return Math.max(1, Math.ceil((distance / DEFAULT_RESCUE_SPEED_KMH) * 60));
};

const estimateRoadDistanceKm = (straightDistanceKm: number, routeRiskScore: number) => {
  const terrainFactor = 1 + Math.min(0.45, routeRiskScore / 220);
  const congestionFactor = 1 + Math.min(0.2, routeRiskScore / 320);
  return Number((straightDistanceKm * terrainFactor * congestionFactor).toFixed(2));
};

const estimateRouteDurationMinutes = (roadDistanceKm: number, routeRiskScore: number) => {
  const adjustedSpeedKmh = Math.max(14, DEFAULT_RESCUE_SPEED_KMH - Math.min(18, routeRiskScore / 5));
  return Number(((roadDistanceKm / adjustedSpeedKmh) * 60).toFixed(1));
};

const computeLegSelectionScore = (input: {
  legDistanceKm: number;
  severity: SosSeverity;
  peopleCount?: number | null;
  injuryStatus?: string | null;
  travelCostScore: number;
}) => {
  const severityBoost = severityPriorityScore(input.severity) / 18;
  const peopleBoost = Math.min(12, (input.peopleCount ?? 1) * 0.45);
  const injuryBoost = input.injuryStatus ? 2.5 : 0;
  return Number((input.legDistanceKm + input.travelCostScore * 0.4 - severityBoost - peopleBoost - injuryBoost).toFixed(2));
};

const buildOptimizedRoutePlan = <
  T extends {
    latitude: number;
    longitude: number;
    severity: SosSeverity;
    peopleCount?: number | null;
    injuryStatus?: string | null;
    routeRiskScore: number;
    travelCostScore: number;
  }
>(
  items: T[],
  startLatitude: number,
  startLongitude: number
) => {
  const remaining = [...items];
  const planned: Array<
    T & {
      routeOrder: number;
      legDistanceKm: number;
      routeCumulativeKm: number;
      routeEtaMinutes: number;
      routeSelectionScore: number;
    }
  > = [];

  let currentLatitude = startLatitude;
  let currentLongitude = startLongitude;
  let cumulativeDistanceKm = 0;
  let cumulativeMinutes = 0;
  let routeOrder = 1;

  while (remaining.length > 0) {
    let bestIndex = 0;
    let bestLegDistanceKm = Number.POSITIVE_INFINITY;
    let bestLegMinutes = 0;
    let bestScore = Number.POSITIVE_INFINITY;

    remaining.forEach((candidate, index) => {
      const straightDistanceKm = distanceKm(currentLatitude, currentLongitude, candidate.latitude, candidate.longitude);
      const legDistanceKm = estimateRoadDistanceKm(straightDistanceKm, candidate.routeRiskScore);
      const legMinutes = estimateRouteDurationMinutes(legDistanceKm, candidate.routeRiskScore);
      const selectionScore = computeLegSelectionScore({
        legDistanceKm,
        severity: candidate.severity,
        peopleCount: candidate.peopleCount,
        injuryStatus: candidate.injuryStatus,
        travelCostScore: candidate.travelCostScore
      });

      if (selectionScore < bestScore) {
        bestIndex = index;
        bestLegDistanceKm = legDistanceKm;
        bestLegMinutes = legMinutes;
        bestScore = selectionScore;
      }
    });

    const selected = remaining.splice(bestIndex, 1)[0]!;
    cumulativeDistanceKm += bestLegDistanceKm;
    cumulativeMinutes += bestLegMinutes;

    planned.push({
      ...selected,
      routeOrder,
      legDistanceKm: Number(bestLegDistanceKm.toFixed(2)),
      routeCumulativeKm: Number(cumulativeDistanceKm.toFixed(2)),
      routeEtaMinutes: Number(cumulativeMinutes.toFixed(1)),
      routeSelectionScore: bestScore
    });

    currentLatitude = selected.latitude;
    currentLongitude = selected.longitude;
    routeOrder += 1;
  }

  return planned;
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
    ownedOnly?: boolean;
  }
) => {
  const limit = query.limit ?? 20;
  const page = query.page ?? 1;
  const skip = (page - 1) * limit;

  const ownershipClause = query.ownedOnly
    ? { userId: actor.userId }
    : actor.role === UserRole.USER
      ? { userId: actor.userId }
      : query.mineOnly
        ? actor.role === UserRole.RESCUER
          ? { assignedRescuerId: actor.userId }
          : {}
        : {};

  const whereClause = {
    ...(query.status ? { status: query.status } : {}),
    ...ownershipClause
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
    optimizeRoute?: boolean;
  }
) => {
  if (actor.role === UserRole.USER) {
    throw new AppError("Only rescuer/admin can view nearby SOS list", 403);
  }

  const pagination = getPagination(query.limit?.toString(), query.page?.toString());

  const [rows, activeIncidents] = await Promise.all([
    prisma.sosEvent.findMany({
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
      orderBy: { createdAt: "desc" }
    }),
    prisma.incident.findMany({
      where: {
        status: IncidentStatus.ACTIVE
      },
      select: {
        latitude: true,
        longitude: true,
        severity: true
      }
    })
  ]);

  const items = rows
    .map((row) => {
      const distanceToEventKm = distanceKm(query.latitude, query.longitude, row.latitude, row.longitude);
      const peopleBonus = row.peopleCount ? Math.min(20, row.peopleCount * 2) : 0;
      const injuryBonus = row.injuryStatus ? 10 : 0;
      const localRisk = activeIncidents.reduce((sum, incident) => {
        const incidentDistance = distanceKm(row.latitude, row.longitude, incident.latitude, incident.longitude);
        if (incidentDistance > 3) return sum;

        const severityWeight =
          incident.severity === "CRITICAL"
            ? 45
            : incident.severity === "HIGH"
              ? 30
              : incident.severity === "MEDIUM"
                ? 18
                : 10;
        const closenessWeight = Math.max(0, 1 - incidentDistance / 3);
        return sum + severityWeight * closenessWeight;
      }, 0);

      const distancePenalty = Math.min(25, distanceToEventKm);
      const terrainPenalty = Math.min(35, localRisk / 2);
      const travelCostScore = Number((distancePenalty + terrainPenalty).toFixed(2));
      const priorityScore = severityPriorityScore(row.severity) + peopleBonus + injuryBonus - travelCostScore;
      const routeRiskScore = Number(Math.min(100, localRisk).toFixed(2));
      const routeDistanceKm = estimateRoadDistanceKm(distanceToEventKm, routeRiskScore);
      const routeDurationMinutes = estimateRouteDurationMinutes(routeDistanceKm, routeRiskScore);

      return {
        ...row,
        distanceToEventKm,
        routeRiskScore,
        travelCostScore,
        priorityScore,
      etaMinutes: estimateEtaMinutes(distanceToEventKm),
      routeDistanceKm,
      routeDurationMinutes
    };
  })
    .filter((row) => row.distanceToEventKm <= query.radiusKm)
    .sort((a, b) => {
      if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
      if (a.travelCostScore !== b.travelCostScore) return a.travelCostScore - b.travelCostScore;
      if (a.distanceToEventKm !== b.distanceToEventKm) return a.distanceToEventKm - b.distanceToEventKm;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });

  const paginatedItems = items.slice(pagination.skip, pagination.skip + pagination.limit);

  const optimizedItems = query.optimizeRoute
    ? buildOptimizedRoutePlan(paginatedItems, query.latitude, query.longitude)
    : paginatedItems;

  return {
    items: optimizedItems,
    page: pagination.page,
    limit: pagination.limit,
    total: items.length,
    optimization: {
      enabled: Boolean(query.optimizeRoute),
      model: query.optimizeRoute ? "risk_weighted_greedy_v1" : "priority_sort_v1"
    }
  };
};

export const updateSosStatus = async (
  actor: { userId: string; role: UserRole },
  sosEventId: string,
  input: { status: SosStatus; note?: string; proofMediaUrl?: string; proofMediaType?: "IMAGE" | "VIDEO" }
) => {
  const event = await prisma.sosEvent.findUnique({
    where: { id: sosEventId }
  });
  if (!event) {
    throw new AppError("SOS event not found", 404);
  }

  const isAdmin = actor.role === UserRole.ADMIN;
  const isRescuer = actor.role === UserRole.RESCUER;
  const isRescueRole = isAdmin || isRescuer;
  if (!isRescueRole) {
    throw new AppError("Only rescuer/admin can update SOS status", 403);
  }

  if (input.status === SosStatus.RESOLVED && !input.note?.trim() && !input.proofMediaUrl) {
    throw new AppError("Cần ghi chú hoặc minh chứng ảnh/video trước khi xác nhận đã cứu xong.", 400);
  }

  const isAssignedToActor = event.assignedRescuerId === actor.userId;

  if (!isAdmin && input.status !== SosStatus.IN_PROGRESS && input.status !== SosStatus.RESOLVED) {
    throw new AppError("Rescuer can only set status to IN_PROGRESS or RESOLVED", 403);
  }

  if (!isAdmin && input.status === SosStatus.IN_PROGRESS && event.assignedRescuerId && !isAssignedToActor) {
    throw new AppError("SOS already assigned to another rescuer", 403);
  }

  if (!isAdmin && input.status === SosStatus.RESOLVED) {
    if (!event.assignedRescuerId) {
      throw new AppError("Rescuer must claim SOS before resolving", 403);
    }
    if (!isAssignedToActor) {
      throw new AppError("Only assigned rescuer can resolve this SOS", 403);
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

    if (input.status === SosStatus.IN_PROGRESS && isRescueRole) {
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
        note: input.note,
        proofMediaUrl: input.status === SosStatus.RESOLVED ? input.proofMediaUrl : undefined,
        proofMediaType: input.status === SosStatus.RESOLVED ? input.proofMediaType : undefined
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
