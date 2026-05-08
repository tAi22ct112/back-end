import { UserRole } from "@prisma/client";
import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { env } from "../../config/env";
import { authenticate } from "../../middlewares/auth";

const resolvePublicBaseUrl = (req: {
  headers: Record<string, unknown>;
  get: (name: string) => string | undefined;
  protocol: string;
}) => {
  if (env.PUBLIC_BASE_URL) {
    return env.PUBLIC_BASE_URL.replace(/\/+$/, "");
  }

  const forwardedProto = req.headers["x-forwarded-proto"];
  const proto =
    typeof forwardedProto === "string"
      ? forwardedProto.split(",")[0]?.trim()
      : req.protocol || "http";
  const host = req.get("host");
  if (!host) return "";

  return `${proto}://${host}`;
};

export const systemRouter = Router();

systemRouter.get(
  "/discovery",
  asyncHandler(async (req, res) => {
    const apiBaseUrl = resolvePublicBaseUrl(req);
    res.json({
      apiBaseUrl,
      timestamp: new Date().toISOString()
    });
  })
);

const ROLE_CAPABILITIES: Record<UserRole, string[]> = {
  USER: [
    "auth.login",
    "profile.update",
    "sos.create",
    "sos.track_own",
    "sos.wait_for_rescue",
    "checkin.safe_status",
    "map.shelters",
    "map.incidents",
    "map.hotlines",
    "contacts.manage_own"
  ],
  RESCUER: [
    "auth.login",
    "sos.list_nearby",
    "sos.assign_self",
    "sos.resolve_assigned",
    "map.nearby_users",
    "map.nearby_rescuers",
    "map.hotlines",
    "checkin.live_location",
    "news.read"
  ],
  ADMIN: [
    "admin.dashboard",
    "admin.spam_review",
    "admin.hotline.crud",
    "admin.users.crud",
    "admin.sos.review",
    "admin.sos.assign",
    "admin.notifications.broadcast",
    "admin.incidents.crud",
    "admin.shelters.crud",
    "sos.full_access",
    "map.full_access",
    "users.full_access",
    "notifications.broadcast",
    "news.manage"
  ]
};

systemRouter.get(
  "/capabilities",
  authenticate,
  asyncHandler(async (req, res) => {
    const role = req.authUser!.role;
    res.json({
      role,
      capabilities: ROLE_CAPABILITIES[role],
      allRoles: ROLE_CAPABILITIES
    });
  })
);
