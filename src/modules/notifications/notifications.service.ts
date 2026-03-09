import { NotificationType } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/appError";
import { getPagination } from "../../utils/pagination";

export const listNotifications = async (
  userId: string,
  query: { limit?: string; page?: string; unreadOnly?: boolean | string }
) => {
  const { limit, page, skip } = getPagination(query.limit, query.page);
  const unreadOnly = query.unreadOnly === true || query.unreadOnly === "true";

  const whereClause = {
    userId,
    ...(unreadOnly ? { isRead: false } : {})
  };

  const [items, total] = await Promise.all([
    prisma.notification.findMany({
      where: whereClause,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit
    }),
    prisma.notification.count({ where: whereClause })
  ]);

  return {
    items,
    page,
    limit,
    total
  };
};

export const markNotificationRead = async (userId: string, notificationId: string) => {
  const notification = await prisma.notification.findUnique({
    where: { id: notificationId }
  });

  if (!notification || notification.userId !== userId) {
    throw new AppError("Notification not found", 404);
  }

  return prisma.notification.update({
    where: { id: notificationId },
    data: {
      isRead: true,
      readAt: new Date()
    }
  });
};

export const registerDevice = async (userId: string, input: { platform: string; deviceToken: string }) => {
  return prisma.device.upsert({
    where: {
      userId_deviceToken: {
        userId,
        deviceToken: input.deviceToken
      }
    },
    create: {
      userId,
      platform: input.platform,
      deviceToken: input.deviceToken
    },
    update: {
      platform: input.platform,
      isActive: true
    }
  });
};

export const createBulkNotifications = async (input: {
  userIds: string[];
  title: string;
  body: string;
  type: NotificationType;
  data?: object;
}) => {
  if (input.userIds.length === 0) {
    return 0;
  }

  const rows = input.userIds.map((userId) => ({
    userId,
    title: input.title,
    body: input.body,
    type: input.type,
    data: input.data
  }));

  const result = await prisma.notification.createMany({
    data: rows
  });

  return result.count;
};

export const sendPushToUsers = async (userIds: string[], title: string, body: string) => {
  if (userIds.length === 0) {
    return;
  }

  const devices = await prisma.device.findMany({
    where: {
      userId: {
        in: userIds
      },
      isActive: true
    },
    select: {
      userId: true,
      platform: true,
      deviceToken: true
    }
  });

  if (devices.length === 0) {
    return;
  }

  // TODO: Replace with FCM/APNs integration in production.
  console.log("Push notification simulation", {
    title,
    body,
    devices: devices.length
  });
};
