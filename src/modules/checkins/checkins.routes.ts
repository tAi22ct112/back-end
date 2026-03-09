import { Router } from "express";
import { authenticate } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { asyncHandler } from "../../utils/asyncHandler";
import { createCheckinSchema, listCheckinsQuerySchema, syncCheckinsQuerySchema } from "./checkins.schemas";
import { createCheckin, listMyCheckins, syncMyCheckins } from "./checkins.service";

export const checkinsRouter = Router();
checkinsRouter.use(authenticate);

checkinsRouter.post(
  "/",
  validate(createCheckinSchema),
  asyncHandler(async (req, res) => {
    const checkin = await createCheckin(req.authUser!.userId, req.body);
    res.status(201).json(checkin);
  })
);

checkinsRouter.get(
  "/me",
  validate(listCheckinsQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const data = await listMyCheckins(req.authUser!.userId, req.query as { limit?: string; page?: string });
    res.json(data);
  })
);

checkinsRouter.get(
  "/sync",
  validate(syncCheckinsQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const rows = await syncMyCheckins(
      req.authUser!.userId,
      req.query as unknown as { since?: string; limit: number }
    );
    res.json({
      items: rows
    });
  })
);
