import { CheckinStatus, IncidentStatus, RescueHotlineType, ShelterStatus, UserRole } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/appError";
import { distanceKm, geohashPrefixesForRadiusSearch } from "../../utils/geo";
import { getLatestCheckinsByUsers } from "../checkins/checkins.service";

const withDistance = <T extends { latitude: number; longitude: number }>(
  rows: T[],
  latitude?: number,
  longitude?: number,
  radiusKm = 20
) => {
  if (latitude === undefined || longitude === undefined) {
    return rows.map((row) => ({ ...row, distanceKm: null }));
  }

  return rows
    .map((row) => ({
      ...row,
      distanceKm: distanceKm(latitude, longitude, row.latitude, row.longitude)
    }))
    .filter((row) => row.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
};

export const getShelters = async (query: {
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  status?: ShelterStatus;
}) => {
  const rows = await prisma.shelter.findMany({
    where: {
      ...(query.status ? { status: query.status } : {})
    },
    orderBy: {
      createdAt: "desc"
    }
  });

  return withDistance(rows, query.latitude, query.longitude, query.radiusKm ?? 20);
};

export const getIncidents = async (query: {
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  status?: IncidentStatus;
}) => {
  const rows = await prisma.incident.findMany({
    where: {
      ...(query.status ? { status: query.status } : {})
    },
    orderBy: {
      createdAt: "desc"
    }
  });

  return withDistance(rows, query.latitude, query.longitude, query.radiusKm ?? 20);
};

export const getRescueHotlines = async (query: {
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  regionCode?: string;
  district?: string;
  ward?: string;
  type?: RescueHotlineType;
  includeInactive?: boolean;
}) => {
  const rows = await prisma.rescueHotline.findMany({
    where: {
      ...(query.includeInactive ? {} : { isActive: true }),
      ...(query.regionCode ? { regionCode: query.regionCode } : {}),
      ...(query.district ? { district: query.district } : {}),
      ...(query.ward ? { ward: query.ward } : {}),
      ...(query.type ? { type: query.type } : {})
    },
    orderBy: [{ priority: "asc" }, { updatedAt: "desc" }]
  });

  if (query.latitude === undefined || query.longitude === undefined) {
    return rows.map((row) => ({
      ...row,
      distanceKm: null
    }));
  }

  const radiusKm = query.radiusKm ?? 20;

  return rows
    .map((row) => {
      if (row.latitude === null || row.longitude === null) {
        return {
          ...row,
          distanceKm: null
        };
      }

      return {
        ...row,
        distanceKm: distanceKm(query.latitude!, query.longitude!, row.latitude, row.longitude)
      };
    })
    .filter((row) => row.distanceKm !== null && row.distanceKm <= radiusKm)
    .sort((a, b) => {
      if (a.distanceKm === null || b.distanceKm === null) return 0;
      return a.distanceKm - b.distanceKm;
    });
};

export const getNearbyUsers = async (
  actor: { userId: string; role: UserRole },
  query: { latitude?: number; longitude?: number; radiusKm?: number }
) => {
  if (actor.role === UserRole.USER) {
    throw new AppError("Only rescuer/admin can view nearby users", 403);
  }

  if (query.latitude === undefined || query.longitude === undefined) {
    throw new AppError("latitude and longitude are required", 400);
  }

  const radiusKm = query.radiusKm ?? 20;
  const geohashPrefixes = geohashPrefixesForRadiusSearch(query.latitude, query.longitude, radiusKm);
  const latestCheckins = await getLatestCheckinsByUsers({
    geohashPrefixes,
    statuses: [CheckinStatus.SAFE, CheckinStatus.NEED_HELP],
    limit: 5000
  });

  const nearby = latestCheckins
    .map((row) => ({
      ...row,
      distanceKm: distanceKm(query.latitude!, query.longitude!, row.latitude, row.longitude)
    }))
    .filter((row) => row.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const userIds = nearby.map((row) => row.userId);
  const users = await prisma.user.findMany({
    where: {
      id: {
        in: userIds
      }
    },
    select: {
      id: true,
      fullName: true,
      phone: true,
      role: true
    }
  });
  const userMap = new Map(users.map((user) => [user.id, user]));

  return nearby.map((row) => ({
    ...row,
    user: userMap.get(row.userId) ?? null
  }));
};

export const getNearbyRescuers = async (
  query: { latitude?: number; longitude?: number; radiusKm?: number }
) => {
  if (query.latitude === undefined || query.longitude === undefined) {
    throw new AppError("latitude and longitude are required", 400);
  }

  const radiusKm = query.radiusKm ?? 20;
  const geohashPrefixes = geohashPrefixesForRadiusSearch(query.latitude, query.longitude, radiusKm);

  const latestCheckins = await getLatestCheckinsByUsers({
    geohashPrefixes,
    roles: [UserRole.RESCUER, UserRole.ADMIN],
    statuses: [CheckinStatus.SAFE, CheckinStatus.NEED_HELP],
    limit: 5000
  });

  const nearby = latestCheckins
    .map((row) => ({
      ...row,
      distanceKm: distanceKm(query.latitude!, query.longitude!, row.latitude, row.longitude)
    }))
    .filter((row) => row.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const userIds = nearby.map((row) => row.userId);
  const rescuers = await prisma.user.findMany({
    where: {
      id: {
        in: userIds
      }
    },
    select: {
      id: true,
      fullName: true,
      phone: true,
      role: true
    }
  });

  const userMap = new Map(rescuers.map((user) => [user.id, user]));

  return nearby.map((row) => ({
    ...row,
    user: userMap.get(row.userId) ?? null
  }));
};
