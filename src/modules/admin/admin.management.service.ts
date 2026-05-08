import {
  IncidentSeverity,
  IncidentStatus,
  NotificationType,
  ShelterStatus,
  SosSeverity,
  SosStatus,
  UserRole
} from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/appError";
import { getPagination } from "../../utils/pagination";
import { createBulkNotifications, sendPushToUsers } from "../notifications/notifications.service";

const safeUserSelect = {
  id: true,
  phone: true,
  email: true,
  fullName: true,
  avatarUrl: true,
  address: true,
  bloodType: true,
  role: true,
  isVerified: true,
  createdAt: true,
  updatedAt: true
} as const;

const severityPriorityScore = (severity: SosSeverity) => {
  if (severity === SosSeverity.CRITICAL) return 100;
  if (severity === SosSeverity.HIGH) return 70;
  if (severity === SosSeverity.MEDIUM) return 45;
  return 20;
};

const getAdminSosPriorityScore = (row: {
  severity: SosSeverity;
  peopleCount?: number | null;
  injuryStatus?: string | null;
  spamScore?: number | null;
  createdAt: Date;
}) => {
  const peopleBonus = row.peopleCount ? Math.min(25, row.peopleCount * 2.5) : 0;
  const injuryBonus = row.injuryStatus ? 10 : 0;
  const spamPenalty = row.spamScore ? Math.min(40, row.spamScore / 2) : 0;
  return Number((severityPriorityScore(row.severity) + peopleBonus + injuryBonus - spamPenalty).toFixed(2));
};

export const listAdminUsers = async (query: { role?: UserRole; search?: string; page?: number; limit?: number }) => {
  const pagination = getPagination(query.limit?.toString(), query.page?.toString());
  const search = query.search?.trim();

  const where = {
    ...(query.role ? { role: query.role } : {}),
    ...(search
      ? {
          OR: [
            { fullName: { contains: search, mode: "insensitive" as const } },
            { phone: { contains: search, mode: "insensitive" as const } },
            { email: { contains: search, mode: "insensitive" as const } },
            { address: { contains: search, mode: "insensitive" as const } }
          ]
        }
      : {})
  };

  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: safeUserSelect,
      orderBy: [{ createdAt: "desc" }]
    }),
    prisma.user.count({ where })
  ]);

  return {
    items: items.slice(pagination.skip, pagination.skip + pagination.limit),
    total,
    page: pagination.page,
    limit: pagination.limit
  };
};

export const updateAdminUser = async (
  adminId: string,
  userId: string,
  input: {
    fullName?: string;
    address?: string;
    bloodType?: string;
    avatarUrl?: string;
    role?: UserRole;
    isVerified?: boolean;
  }
) => {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true }
  });

  if (!existing) {
    throw new AppError("User not found", 404);
  }

  if (Object.keys(input).length === 0) {
    throw new AppError("No fields to update", 400);
  }

  if (adminId === userId && input.role && input.role !== UserRole.ADMIN) {
    throw new AppError("Cannot remove your own admin role", 400);
  }

  return prisma.user.update({
    where: { id: userId },
    data: input,
    select: safeUserSelect
  });
};

export const listAdminSosEvents = async (query: {
  status?: SosStatus;
  page?: number;
  limit?: number;
}) => {
  const pagination = getPagination(query.limit?.toString(), query.page?.toString());
  const where = {
    ...(query.status ? { status: query.status } : {})
  };

  const [rows, total] = await Promise.all([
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
            phone: true,
            role: true
          }
        }
      },
      orderBy: [{ createdAt: "desc" }]
    }),
    prisma.sosEvent.count({ where })
  ]);

  const items = rows
    .map((row) => ({
      ...row,
      priorityScore: getAdminSosPriorityScore(row)
    }))
    .sort((a, b) => {
      if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });

  return {
    items: items.slice(pagination.skip, pagination.skip + pagination.limit),
    total,
    page: pagination.page,
    limit: pagination.limit
  };
};

export const assignRescuerToSos = async (
  adminId: string,
  sosEventId: string,
  input: { rescuerId: string; note?: string }
) => {
  const [event, rescuer] = await Promise.all([
    prisma.sosEvent.findUnique({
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
    }),
    prisma.user.findUnique({
      where: { id: input.rescuerId },
      select: {
        id: true,
        fullName: true,
        phone: true,
        role: true
      }
    })
  ]);

  if (!event) {
    throw new AppError("SOS event not found", 404);
  }

  if (!rescuer || (rescuer.role !== UserRole.RESCUER && rescuer.role !== UserRole.ADMIN)) {
    throw new AppError("Assigned user must be a rescuer or admin", 400);
  }

  if (event.status === SosStatus.CANCELLED || event.status === SosStatus.RESOLVED) {
    throw new AppError("Cannot assign a closed SOS", 400);
  }

  const note = input.note?.trim() || `Admin assigned to ${rescuer.fullName || rescuer.phone}`;
  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.sosEvent.update({
      where: { id: sosEventId },
      data: {
        assignedRescuerId: rescuer.id,
        status: SosStatus.IN_PROGRESS
      }
    });

    await tx.sosUpdate.create({
      data: {
        sosEventId,
        updatedById: adminId,
        status: SosStatus.IN_PROGRESS,
        note
      }
    });

    return next;
  });

  await createBulkNotifications({
    userIds: [rescuer.id, event.userId],
    title: "Phân công cứu hộ",
    body: `SOS đã được giao cho ${rescuer.fullName || rescuer.phone}.`,
    type: NotificationType.SYSTEM,
    data: {
      sosEventId,
      rescuerId: rescuer.id,
      assignedById: adminId
    }
  });
  await sendPushToUsers([rescuer.id, event.userId], "Phân công cứu hộ", `SOS đã được giao cho ${rescuer.fullName || rescuer.phone}.`);

  return prisma.sosEvent.findUnique({
    where: { id: updated.id },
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
      },
      updates: {
        orderBy: { createdAt: "asc" }
      }
    }
  });
};

export const reviewSosEvent = async (
  adminId: string,
  sosEventId: string,
  input: { verdict: "VALID" | "FALSE"; note?: string }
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
      }
    }
  });

  if (!event) {
    throw new AppError("SOS event not found", 404);
  }

  const note =
    input.note?.trim() ||
    (input.verdict === "FALSE" ? "Admin marked SOS as false alarm." : "Admin reviewed SOS as valid.");
  await prisma.$transaction(async (tx) => {
    if (input.verdict === "FALSE") {
      await tx.sosEvent.update({
        where: { id: sosEventId },
        data: {
          status: SosStatus.CANCELLED,
          resolvedAt: new Date(),
          assignedRescuerId: null
        }
      });
    }

    await tx.sosUpdate.create({
      data: {
        sosEventId,
        updatedById: adminId,
        status: input.verdict === "FALSE" ? SosStatus.CANCELLED : undefined,
        note
      }
    });
  });

  if (input.verdict === "FALSE") {
    await createBulkNotifications({
      userIds: [event.userId],
      title: "SOS đã bị khóa",
      body: note,
      type: NotificationType.SYSTEM,
      data: {
        sosEventId,
        verdict: input.verdict
      }
    });
    await sendPushToUsers([event.userId], "SOS đã bị khóa", note);
  }

  return prisma.sosEvent.findUnique({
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
      },
      updates: {
        orderBy: { createdAt: "asc" }
      }
    }
  });
};

export const broadcastEmergencyNotification = async (input: {
  audience: "ALL" | "USER" | "RESCUER" | "ADMIN";
  title: string;
  body: string;
}) => {
  const recipients = await prisma.user.findMany({
    where: input.audience === "ALL" ? {} : { role: input.audience },
    select: { id: true }
  });

  const userIds = recipients.map((user) => user.id);
  const count = await createBulkNotifications({
    userIds,
    title: input.title,
    body: input.body,
    type: NotificationType.SYSTEM,
    data: {
      audience: input.audience
    }
  });

  await sendPushToUsers(userIds, input.title, input.body);

  return {
    count,
    recipients: userIds.length
  };
};

export const listAdminIncidents = async (query: {
  status?: IncidentStatus;
  search?: string;
  page?: number;
  limit?: number;
}) => {
  const pagination = getPagination(query.limit?.toString(), query.page?.toString());
  const search = query.search?.trim();

  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: "insensitive" as const } },
            { description: { contains: search, mode: "insensitive" as const } }
          ]
        }
      : {})
  };

  const [items, total] = await Promise.all([
    prisma.incident.findMany({
      where,
      orderBy: { createdAt: "desc" }
    }),
    prisma.incident.count({ where })
  ]);

  return {
    items: items.slice(pagination.skip, pagination.skip + pagination.limit),
    total,
    page: pagination.page,
    limit: pagination.limit
  };
};

export const createAdminIncident = async (input: {
  title: string;
  description?: string;
  latitude: number;
  longitude: number;
  severity: IncidentSeverity;
  status: IncidentStatus;
}) => {
  return prisma.incident.create({
    data: input
  });
};

export const updateAdminIncident = async (incidentId: string, input: Partial<{
  title: string;
  description?: string;
  latitude: number;
  longitude: number;
  severity: IncidentSeverity;
  status: IncidentStatus;
}>) => {
  const existing = await prisma.incident.findUnique({
    where: { id: incidentId },
    select: { id: true }
  });

  if (!existing) {
    throw new AppError("Incident not found", 404);
  }

  if (Object.keys(input).length === 0) {
    throw new AppError("No fields to update", 400);
  }

  return prisma.incident.update({
    where: { id: incidentId },
    data: input
  });
};

export const deleteAdminIncident = async (incidentId: string) => {
  const existing = await prisma.incident.findUnique({
    where: { id: incidentId },
    select: { id: true }
  });

  if (!existing) {
    throw new AppError("Incident not found", 404);
  }

  await prisma.incident.delete({
    where: { id: incidentId }
  });
};

export const listAdminShelters = async (query: {
  status?: ShelterStatus;
  search?: string;
  page?: number;
  limit?: number;
}) => {
  const pagination = getPagination(query.limit?.toString(), query.page?.toString());
  const search = query.search?.trim();

  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { address: { contains: search, mode: "insensitive" as const } },
            { phone: { contains: search, mode: "insensitive" as const } }
          ]
        }
      : {})
  };

  const [items, total] = await Promise.all([
    prisma.shelter.findMany({
      where,
      orderBy: { createdAt: "desc" }
    }),
    prisma.shelter.count({ where })
  ]);

  return {
    items: items.slice(pagination.skip, pagination.skip + pagination.limit),
    total,
    page: pagination.page,
    limit: pagination.limit
  };
};

export const createAdminShelter = async (input: {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  capacity?: number;
  availableSlots?: number;
  phone?: string;
  status: ShelterStatus;
}) => {
  return prisma.shelter.create({
    data: {
      ...input,
      availableSlots:
        input.availableSlots !== undefined
          ? input.availableSlots
          : input.capacity !== undefined
            ? input.capacity
            : undefined
    }
  });
};

export const updateAdminShelter = async (
  shelterId: string,
  input: Partial<{
    name: string;
    address: string;
    latitude: number;
    longitude: number;
    capacity?: number;
    availableSlots?: number;
    phone?: string;
    status: ShelterStatus;
  }>
) => {
  const existing = await prisma.shelter.findUnique({
    where: { id: shelterId },
    select: { id: true }
  });

  if (!existing) {
    throw new AppError("Shelter not found", 404);
  }

  if (Object.keys(input).length === 0) {
    throw new AppError("No fields to update", 400);
  }

  return prisma.shelter.update({
    where: { id: shelterId },
    data: input
  });
};

export const deleteAdminShelter = async (shelterId: string) => {
  const existing = await prisma.shelter.findUnique({
    where: { id: shelterId },
    select: { id: true }
  });

  if (!existing) {
    throw new AppError("Shelter not found", 404);
  }

  await prisma.shelter.delete({
    where: { id: shelterId }
  });
};
