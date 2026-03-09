import { Router } from "express";
import { authenticate, authorizeRoles } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { asyncHandler } from "../../utils/asyncHandler";
import { dashboardQuerySchema, suspiciousSosQuerySchema } from "./admin.schemas";
import { getAdminDashboard, listSuspiciousSos } from "./admin.service";

export const adminRouter = Router();
adminRouter.use(authenticate);
adminRouter.use(authorizeRoles("ADMIN"));

adminRouter.get(
  "/dashboard",
  validate(dashboardQuerySchema, "query"),
  asyncHandler(async (_req, res) => {
    const query = _req.query as unknown as {
      hours?: number;
      bucketMinutes?: number;
    };
    const data = await getAdminDashboard({
      hours: query.hours ? Number(query.hours) : undefined,
      bucketMinutes: query.bucketMinutes ? Number(query.bucketMinutes) : undefined
    });
    res.json(data);
  })
);

adminRouter.get(
  "/spam/sos",
  validate(suspiciousSosQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as {
      minSpamScore?: number;
      page?: number;
      limit?: number;
    };
    const data = await listSuspiciousSos({
      minSpamScore: query.minSpamScore ? Number(query.minSpamScore) : undefined,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined
    });
    res.json(data);
  })
);
