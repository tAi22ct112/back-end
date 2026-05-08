import { IncidentStatus, RescueHotlineType, SosStatus, UserRole } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { getPagination } from "../../utils/pagination";
import { AppError } from "../../utils/appError";

const roundCoord = (value: number, precision = 2) => {
  const factor = 10 ** precision;
  return Math.round(value * factor) / factor;
};

const buildBucketList = (sinceMs: number, nowMs: number, bucketMinutes: number) => {
  const bucketMs = bucketMinutes * 60 * 1000;
  const startAligned = Math.floor(sinceMs / bucketMs) * bucketMs;
  const buckets: Array<{
    bucketStart: string;
    total: number;
    bySeverity: {
      LOW: number;
      MEDIUM: number;
      HIGH: number;
      CRITICAL: number;
    };
  }> = [];

  for (let ts = startAligned; ts <= nowMs; ts += bucketMs) {
    buckets.push({
      bucketStart: new Date(ts).toISOString(),
      total: 0,
      bySeverity: {
        LOW: 0,
        MEDIUM: 0,
        HIGH: 0,
        CRITICAL: 0
      }
    });
  }
  return buckets;
};

const findBucketIndex = (sinceMs: number, timestampMs: number, bucketMinutes: number) => {
  const bucketMs = bucketMinutes * 60 * 1000;
  const startAligned = Math.floor(sinceMs / bucketMs) * bucketMs;
  return Math.floor((timestampMs - startAligned) / bucketMs);
};

export const getAdminDashboard = async (options?: { hours?: number; bucketMinutes?: number }) => {
  const hours = options?.hours ?? 24;
  const bucketMinutes = options?.bucketMinutes ?? 30;
  const now = Date.now();
  const sinceWindow = new Date(now - hours * 60 * 60 * 1000);
  const since15m = new Date(now - 15 * 60 * 1000);

  const [
    usersTotal,
    sosTotal,
    sosByStatusRows,
    incidentsActive,
    sheltersOpen,
    recentSos,
    recentRescuerCheckins,
    openAssignmentsByRescuer
  ] =
    await Promise.all([
      prisma.user.count(),
      prisma.sosEvent.count(),
      prisma.sosEvent.groupBy({
        by: ["status"],
        _count: {
          _all: true
        }
      }),
      prisma.incident.count({
        where: {
          status: IncidentStatus.ACTIVE
        }
      }),
      prisma.shelter.count({
        where: {
          status: "OPEN"
        }
      }),
      prisma.sosEvent.findMany({
        where: {
          createdAt: {
            gt: sinceWindow
          },
          status: {
            in: [SosStatus.OPEN, SosStatus.IN_PROGRESS]
          }
        },
        orderBy: {
          createdAt: "desc"
        },
        take: 300,
        select: {
          id: true,
          latitude: true,
          longitude: true,
          severity: true,
          status: true,
          peopleCount: true,
          spamScore: true,
          createdAt: true,
          user: {
            select: {
              fullName: true,
              phone: true
            }
          }
        }
      }),
      prisma.checkin.findMany({
        where: {
          createdAt: {
            gt: since15m
          },
          user: {
            role: {
              in: [UserRole.RESCUER, UserRole.ADMIN]
            }
          }
        },
        select: {
          userId: true
        }
      }),
      prisma.sosEvent.groupBy({
        by: ["assignedRescuerId"],
        where: {
          assignedRescuerId: {
            not: null
          },
          status: {
            in: [SosStatus.OPEN, SosStatus.IN_PROGRESS]
          }
        },
        _count: {
          _all: true
        }
      })
    ]);

  const sosByStatus = {
    OPEN: 0,
    IN_PROGRESS: 0,
    RESOLVED: 0,
    CANCELLED: 0
  };
  for (const row of sosByStatusRows) {
    sosByStatus[row.status] = row._count._all;
  }

  const activeRescuerIds = new Set(recentRescuerCheckins.map((row) => row.userId));
  const rescuerIds = openAssignmentsByRescuer
    .map((row) => row.assignedRescuerId)
    .filter((value): value is string => Boolean(value));
  const rescuerProfiles =
    rescuerIds.length > 0
      ? await prisma.user.findMany({
          where: {
            id: {
              in: rescuerIds
            }
          },
          select: {
            id: true,
            fullName: true,
            phone: true
          }
        })
      : [];
  const rescuerProfileMap = new Map(rescuerProfiles.map((profile) => [profile.id, profile]));

  const heatMapBuckets = new Map<string, { latitude: number; longitude: number; count: number }>();
  for (const row of recentSos) {
    const lat = roundCoord(row.latitude, 2);
    const lng = roundCoord(row.longitude, 2);
    const key = `${lat},${lng}`;
    const existing = heatMapBuckets.get(key);
    if (existing) {
      existing.count += 1;
      continue;
    }
    heatMapBuckets.set(key, {
      latitude: lat,
      longitude: lng,
      count: 1
    });
  }

  const highPrioritySos = recentSos
    .map((row) => {
      const severityScore =
        row.severity === "CRITICAL" ? 100 : row.severity === "HIGH" ? 70 : row.severity === "MEDIUM" ? 45 : 20;
      const peopleScore = row.peopleCount ? Math.min(30, row.peopleCount * 3) : 0;
      const freshnessPenalty = Math.min(30, Math.floor((now - row.createdAt.getTime()) / 60_000));
      const antiSpamPenalty = row.spamScore ? Math.min(40, row.spamScore / 2) : 0;
      const priorityScore = severityScore + peopleScore - freshnessPenalty - antiSpamPenalty;

      return {
        ...row,
        priorityScore
      };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore)
    .slice(0, 12);

  const timeline = buildBucketList(sinceWindow.getTime(), now, bucketMinutes);
  for (const row of recentSos) {
    const index = findBucketIndex(sinceWindow.getTime(), row.createdAt.getTime(), bucketMinutes);
    if (index < 0 || index >= timeline.length) continue;
    timeline[index].total += 1;
    timeline[index].bySeverity[row.severity] += 1;
  }

  const suspiciousSos = recentSos
    .filter((row) => (row.spamScore ?? 0) >= 45)
    .map((row) => ({
      id: row.id,
      createdAt: row.createdAt,
      severity: row.severity,
      status: row.status,
      spamScore: row.spamScore ?? 0,
      peopleCount: row.peopleCount ?? 0,
      user: row.user
    }))
    .sort((a, b) => b.spamScore - a.spamScore)
    .slice(0, 20);

  const rescuerWorkload = openAssignmentsByRescuer
    .map((row) => ({
      rescuerId: row.assignedRescuerId!,
      openAssignments: row._count._all,
      activeInLast15m: activeRescuerIds.has(row.assignedRescuerId!),
      profile: rescuerProfileMap.get(row.assignedRescuerId!)
    }))
    .sort((a, b) => b.openAssignments - a.openAssignments);

  return {
    generatedAt: new Date().toISOString(),
    window: {
      hours,
      bucketMinutes
    },
    summary: {
      usersTotal,
      sosTotal,
      sosInLast24h: recentSos.length,
      sosInWindow: recentSos.length,
      incidentsActive,
      sheltersOpen,
      rescuersActive15m: activeRescuerIds.size
    },
    sosByStatus,
    highPrioritySos,
    heatmap: Array.from(heatMapBuckets.values()).sort((a, b) => b.count - a.count),
    timeline,
    suspiciousSos,
    rescuerWorkload
  };
};

export const listSuspiciousSos = async (query: { minSpamScore?: number; page?: number; limit?: number }) => {
  const minSpamScore = query.minSpamScore ?? 45;
  const pagination = getPagination(query.limit?.toString(), query.page?.toString());

  const where = {
    spamScore: {
      gte: minSpamScore
    }
  };

  const [items, total] = await Promise.all([
    prisma.sosEvent.findMany({
      where,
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
      orderBy: [
        {
          spamScore: "desc"
        },
        {
          createdAt: "desc"
        }
      ],
      skip: pagination.skip,
      take: pagination.limit
    }),
    prisma.sosEvent.count({ where })
  ]);

  return {
    items,
    total,
    page: pagination.page,
    limit: pagination.limit
  };
};

export const listHotlines = async (query: {
  regionCode?: string;
  district?: string;
  ward?: string;
  type?: RescueHotlineType;
  includeInactive?: boolean;
  page?: number;
  limit?: number;
}) => {
  const pagination = getPagination(query.limit?.toString(), query.page?.toString());
  const where = {
    ...(query.includeInactive ? {} : { isActive: true }),
    ...(query.regionCode ? { regionCode: query.regionCode } : {}),
    ...(query.district ? { district: query.district } : {}),
    ...(query.ward ? { ward: query.ward } : {}),
    ...(query.type ? { type: query.type } : {})
  };

  const [items, total] = await Promise.all([
    prisma.rescueHotline.findMany({
      where,
      orderBy: [{ priority: "asc" }, { updatedAt: "desc" }],
      skip: pagination.skip,
      take: pagination.limit
    }),
    prisma.rescueHotline.count({ where })
  ]);

  return {
    items,
    total,
    page: pagination.page,
    limit: pagination.limit
  };
};

export const createHotline = async (input: {
  regionCode: string;
  regionName: string;
  district?: string;
  ward?: string;
  agencyName: string;
  phone: string;
  type: RescueHotlineType;
  latitude?: number;
  longitude?: number;
  priority: number;
  isActive: boolean;
  notes?: string;
}) => {
  return prisma.rescueHotline.create({
    data: input
  });
};

export const updateHotline = async (
  hotlineId: string,
  input: {
    regionCode?: string;
    regionName?: string;
    district?: string;
    ward?: string;
    agencyName?: string;
    phone?: string;
    type?: RescueHotlineType;
    latitude?: number;
    longitude?: number;
    priority?: number;
    isActive?: boolean;
    notes?: string;
  }
) => {
  if (Object.keys(input).length === 0) {
    throw new AppError("No fields to update", 400);
  }

  const existing = await prisma.rescueHotline.findUnique({
    where: { id: hotlineId },
    select: { id: true }
  });

  if (!existing) {
    throw new AppError("Hotline not found", 404);
  }

  return prisma.rescueHotline.update({
    where: { id: hotlineId },
    data: input
  });
};

export const deleteHotline = async (hotlineId: string) => {
  const existing = await prisma.rescueHotline.findUnique({
    where: { id: hotlineId },
    select: { id: true }
  });

  if (!existing) {
    throw new AppError("Hotline not found", 404);
  }

  await prisma.rescueHotline.delete({
    where: { id: hotlineId }
  });
};
