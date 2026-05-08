import { Router } from "express";
import { authenticate } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { asyncHandler } from "../../utils/asyncHandler";
import {
  createSosSchema,
  listSosQuerySchema,
  sosIdParamSchema,
  updateSosStatusSchema
} from "./sos.schemas";
import {
  createSosEvent,
  getSosTracking,
  getSosEventById,
  listNearbySosEvents,
  listSosEvents,
  updateSosStatus
} from "./sos.service";

export const sosRouter = Router();
sosRouter.use(authenticate);

sosRouter.post(
  "/",
  validate(createSosSchema),
  asyncHandler(async (req, res) => {
    const event = await createSosEvent(req.authUser!.userId, req.body, { ip: req.ip });
    res.status(201).json(event);
  })
);

sosRouter.get(
  "/",
  validate(listSosQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const events = await listSosEvents(req.authUser!, req.query as unknown as Record<string, string>);
    res.json(events);
  })
);

sosRouter.get(
  "/nearby",
  validate(listSosQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as {
      latitude: number;
      longitude: number;
      radiusKm?: number;
      status?: string;
      page?: number;
      limit?: number;
      optimizeRoute?: boolean;
    };

    if (query.latitude === undefined || query.longitude === undefined) {
      res.status(400).json({ message: "latitude and longitude are required" });
      return;
    }

    const events = await listNearbySosEvents(req.authUser!, {
      latitude: Number(query.latitude),
      longitude: Number(query.longitude),
      radiusKm: query.radiusKm ? Number(query.radiusKm) : 20,
      status: query.status as never,
      page: query.page ? Number(query.page) : 1,
      limit: query.limit ? Number(query.limit) : 20,
      optimizeRoute: Boolean(query.optimizeRoute)
    });
    res.json(events);
  })
);

sosRouter.get(
  "/:id/tracking",
  validate(sosIdParamSchema, "params"),
  asyncHandler(async (req, res) => {
    const tracking = await getSosTracking(req.authUser!, String(req.params.id));
    res.json(tracking);
  })
);

sosRouter.get(
  "/:id",
  validate(sosIdParamSchema, "params"),
  asyncHandler(async (req, res) => {
    const event = await getSosEventById(req.authUser!, String(req.params.id));
    res.json(event);
  })
);

sosRouter.patch(
  "/:id/status",
  validate(sosIdParamSchema, "params"),
  validate(updateSosStatusSchema),
  asyncHandler(async (req, res) => {
    const event = await updateSosStatus(req.authUser!, String(req.params.id), req.body);
    res.json(event);
  })
);
