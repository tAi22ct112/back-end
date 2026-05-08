import { Router } from "express";
import { authenticate } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { asyncHandler } from "../../utils/asyncHandler";
import { getIncidents, getNearbyRescuers, getNearbyUsers, getRescueHotlines, getShelters } from "./map.service";
import {
  incidentsQuerySchema,
  nearbyRescuersQuerySchema,
  nearbyUsersQuerySchema,
  rescueHotlinesQuerySchema,
  sheltersQuerySchema
} from "./map.schemas";

export const mapRouter = Router();
mapRouter.use(authenticate);

mapRouter.get(
  "/shelters",
  validate(sheltersQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const data = await getShelters(req.query as unknown as Record<string, string>);
    res.json({
      items: data
    });
  })
);

mapRouter.get(
  "/incidents",
  validate(incidentsQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const data = await getIncidents(req.query as unknown as Record<string, string>);
    res.json({
      items: data
    });
  })
);

mapRouter.get(
  "/hotlines",
  validate(rescueHotlinesQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const data = await getRescueHotlines(req.query as unknown as Record<string, string>);
    res.json({
      items: data
    });
  })
);

mapRouter.get(
  "/nearby-users",
  validate(nearbyUsersQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const data = await getNearbyUsers(req.authUser!, req.query as unknown as Record<string, string>);
    res.json({
      items: data
    });
  })
);

mapRouter.get(
  "/nearby-rescuers",
  validate(nearbyRescuersQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const data = await getNearbyRescuers(req.query as unknown as Record<string, string>);
    res.json({
      items: data
    });
  })
);
