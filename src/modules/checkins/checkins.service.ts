import { CheckinStatus, Prisma, UserRole } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { encodeGeohash } from "../../utils/geo";
import { getPagination } from "../../utils/pagination";

export interface LatestUserCheckin {
  userId: string;
  latitude: number;
  longitude: number;
  locationAccuracyMeters?: number | null;
  geohash: string | null;
  status: CheckinStatus;
  createdAt: Date;
}

interface LatestCheckinQuery {
  geohashPrefixes?: string[];
  roles?: UserRole[];
  statuses?: CheckinStatus[];
  limit?: number;
}

export const createCheckin = async (
  userId: string,
  input: {
    latitude: number;
    longitude: number;
    locationAccuracyMeters?: number;
    status: CheckinStatus;
    note?: string;
    syncedFromDevice?: string;
  }
) => {
  const geohash = encodeGeohash(input.latitude, input.longitude, 9);

  return prisma.checkin.create({
    data: {
      userId,
      latitude: input.latitude,
      longitude: input.longitude,
      locationAccuracyMeters: input.locationAccuracyMeters,
      geohash,
      status: input.status,
      note: input.note,
      syncedFromDevice: input.syncedFromDevice
    }
  });
};

export const listMyCheckins = async (userId: string, query: { limit?: string; page?: string }) => {
  const { limit, page, skip } = getPagination(query.limit, query.page);
  const [items, total] = await Promise.all([
    prisma.checkin.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit
    }),
    prisma.checkin.count({ where: { userId } })
  ]);

  return {
    items,
    page,
    limit,
    total
  };
};

export const syncMyCheckins = async (userId: string, input: { since?: string; limit: number }) => {
  return prisma.checkin.findMany({
    where: {
      userId,
      ...(input.since
        ? {
            updatedAt: {
              gt: new Date(input.since)
            }
          }
        : {})
    },
    orderBy: { updatedAt: "asc" },
    take: input.limit
  });
};

export const getLatestCheckinsByUsers = async (
  query?: LatestCheckinQuery
): Promise<LatestUserCheckin[]> => {
  const where: Prisma.CheckinWhereInput = {
    ...(query?.statuses?.length
      ? {
          status: {
            in: query.statuses
          }
        }
      : {}),
    ...(query?.roles?.length
      ? {
          user: {
            role: {
              in: query.roles
            }
          }
        }
      : {}),
    ...(query?.geohashPrefixes?.length
      ? {
          OR: [
            ...query.geohashPrefixes.map((prefix) => ({
              geohash: {
                startsWith: prefix
              }
            })),
            {
              geohash: null
            }
          ]
        }
      : {})
  };

  const rows = await prisma.checkin.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: query?.limit ?? 2000,
    select: {
      userId: true,
      latitude: true,
      longitude: true,
      locationAccuracyMeters: true,
      geohash: true,
      status: true,
      createdAt: true
    }
  });

  const seen = new Set<string>();
  const latest: LatestUserCheckin[] = [];
  for (const row of rows) {
    if (seen.has(row.userId)) {
      continue;
    }
    seen.add(row.userId);
    latest.push(row);
  }
  return latest;
};
