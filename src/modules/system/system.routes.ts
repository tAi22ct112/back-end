import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { env } from "../../config/env";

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
