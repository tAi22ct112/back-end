import { Router } from "express";
import { authenticate, authorizeRoles } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { asyncHandler } from "../../utils/asyncHandler";
import {
  adminAssignSosSchema,
  adminBroadcastSchema,
  adminIncidentIdParamSchema,
  adminIncidentSchema,
  adminIncidentsQuerySchema,
  adminReviewSosSchema,
  adminShelterIdParamSchema,
  adminShelterSchema,
  adminSheltersQuerySchema,
  adminSosIdParamSchema,
  adminSosListQuerySchema,
  adminUserIdParamSchema,
  adminUsersQuerySchema,
  createHotlineSchema,
  dashboardQuerySchema,
  hotlineIdParamSchema,
  listHotlinesQuerySchema,
  suspiciousSosQuerySchema,
  updateAdminIncidentSchema,
  updateAdminShelterSchema,
  updateAdminUserSchema,
  updateHotlineSchema
} from "./admin.schemas";
import {
  createHotline,
  deleteHotline,
  getAdminDashboard,
  listHotlines,
  listSuspiciousSos,
  updateHotline
} from "./admin.service";
import {
  assignRescuerToSos,
  broadcastEmergencyNotification,
  createAdminIncident,
  createAdminShelter,
  deleteAdminIncident,
  deleteAdminShelter,
  listAdminIncidents,
  listAdminShelters,
  listAdminSosEvents,
  listAdminUsers,
  reviewSosEvent,
  updateAdminIncident,
  updateAdminShelter,
  updateAdminUser
} from "./admin.management.service";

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
  "/users",
  validate(adminUsersQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as {
      role?: string;
      search?: string;
      page?: number;
      limit?: number;
    };
    const data = await listAdminUsers({
      role: query.role as never,
      search: query.search,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined
    });
    res.json(data);
  })
);

adminRouter.patch(
  "/users/:id",
  validate(adminUserIdParamSchema, "params"),
  validate(updateAdminUserSchema),
  asyncHandler(async (req, res) => {
    const item = await updateAdminUser(req.authUser!.userId, String(req.params.id), req.body);
    res.json(item);
  })
);

adminRouter.get(
  "/sos",
  validate(adminSosListQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as {
      status?: string;
      page?: number;
      limit?: number;
    };
    const data = await listAdminSosEvents({
      status: query.status as never,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined
    });
    res.json(data);
  })
);

adminRouter.post(
  "/sos/:id/assign",
  validate(adminSosIdParamSchema, "params"),
  validate(adminAssignSosSchema),
  asyncHandler(async (req, res) => {
    const item = await assignRescuerToSos(req.authUser!.userId, String(req.params.id), req.body);
    res.json(item);
  })
);

adminRouter.post(
  "/sos/:id/review",
  validate(adminSosIdParamSchema, "params"),
  validate(adminReviewSosSchema),
  asyncHandler(async (req, res) => {
    const item = await reviewSosEvent(req.authUser!.userId, String(req.params.id), req.body);
    res.json(item);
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

adminRouter.post(
  "/notifications/broadcast",
  validate(adminBroadcastSchema),
  asyncHandler(async (req, res) => {
    const result = await broadcastEmergencyNotification(req.body);
    res.status(201).json(result);
  })
);

adminRouter.get(
  "/incidents",
  validate(adminIncidentsQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as {
      status?: string;
      search?: string;
      page?: number;
      limit?: number;
    };

    const data = await listAdminIncidents({
      status: query.status as never,
      search: query.search,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined
    });
    res.json(data);
  })
);

adminRouter.post(
  "/incidents",
  validate(adminIncidentSchema),
  asyncHandler(async (req, res) => {
    const item = await createAdminIncident(req.body);
    res.status(201).json(item);
  })
);

adminRouter.patch(
  "/incidents/:id",
  validate(adminIncidentIdParamSchema, "params"),
  validate(updateAdminIncidentSchema),
  asyncHandler(async (req, res) => {
    const item = await updateAdminIncident(String(req.params.id), req.body);
    res.json(item);
  })
);

adminRouter.delete(
  "/incidents/:id",
  validate(adminIncidentIdParamSchema, "params"),
  asyncHandler(async (req, res) => {
    await deleteAdminIncident(String(req.params.id));
    res.status(204).send();
  })
);

adminRouter.get(
  "/hotlines",
  validate(listHotlinesQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as {
      regionCode?: string;
      district?: string;
      ward?: string;
      type?: string;
      includeInactive?: boolean;
      page?: number;
      limit?: number;
    };

    const data = await listHotlines({
      regionCode: query.regionCode,
      district: query.district,
      ward: query.ward,
      type: query.type as never,
      includeInactive: query.includeInactive,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined
    });

    res.json(data);
  })
);

adminRouter.get(
  "/shelters",
  validate(adminSheltersQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as {
      status?: string;
      search?: string;
      page?: number;
      limit?: number;
    };

    const data = await listAdminShelters({
      status: query.status as never,
      search: query.search,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined
    });
    res.json(data);
  })
);

adminRouter.post(
  "/shelters",
  validate(adminShelterSchema),
  asyncHandler(async (req, res) => {
    const item = await createAdminShelter(req.body);
    res.status(201).json(item);
  })
);

adminRouter.patch(
  "/shelters/:id",
  validate(adminShelterIdParamSchema, "params"),
  validate(updateAdminShelterSchema),
  asyncHandler(async (req, res) => {
    const item = await updateAdminShelter(String(req.params.id), req.body);
    res.json(item);
  })
);

adminRouter.delete(
  "/shelters/:id",
  validate(adminShelterIdParamSchema, "params"),
  asyncHandler(async (req, res) => {
    await deleteAdminShelter(String(req.params.id));
    res.status(204).send();
  })
);

adminRouter.post(
  "/hotlines",
  validate(createHotlineSchema),
  asyncHandler(async (req, res) => {
    const item = await createHotline(req.body);
    res.status(201).json(item);
  })
);

adminRouter.patch(
  "/hotlines/:id",
  validate(hotlineIdParamSchema, "params"),
  validate(updateHotlineSchema),
  asyncHandler(async (req, res) => {
    const item = await updateHotline(String(req.params.id), req.body);
    res.json(item);
  })
);

adminRouter.delete(
  "/hotlines/:id",
  validate(hotlineIdParamSchema, "params"),
  asyncHandler(async (req, res) => {
    await deleteHotline(String(req.params.id));
    res.status(204).send();
  })
);
