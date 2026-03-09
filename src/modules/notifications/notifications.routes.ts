import { Router } from "express";
import { authenticate } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { asyncHandler } from "../../utils/asyncHandler";
import {
  listNotificationsQuerySchema,
  notificationIdParamSchema,
  registerDeviceSchema
} from "./notifications.schemas";
import { listNotifications, markNotificationRead, registerDevice } from "./notifications.service";

export const notificationsRouter = Router();
notificationsRouter.use(authenticate);

notificationsRouter.get(
  "/",
  validate(listNotificationsQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const result = await listNotifications(req.authUser!.userId, req.query as Record<string, string>);
    res.json(result);
  })
);

notificationsRouter.patch(
  "/:id/read",
  validate(notificationIdParamSchema, "params"),
  asyncHandler(async (req, res) => {
    const notification = await markNotificationRead(req.authUser!.userId, String(req.params.id));
    res.json(notification);
  })
);

notificationsRouter.post(
  "/devices/register",
  validate(registerDeviceSchema),
  asyncHandler(async (req, res) => {
    const device = await registerDevice(req.authUser!.userId, req.body);
    res.status(201).json(device);
  })
);
