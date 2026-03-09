import { z } from "zod";

export const listNotificationsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  page: z.coerce.number().int().min(1).optional().default(1),
  unreadOnly: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((value) => {
      if (typeof value === "boolean") {
        return value;
      }
      if (typeof value === "string") {
        return value === "true";
      }
      return false;
    })
});

export const notificationIdParamSchema = z.object({
  id: z.string().cuid()
});

export const registerDeviceSchema = z.object({
  platform: z.string().min(2).max(50),
  deviceToken: z.string().min(10).max(500)
});
