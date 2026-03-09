import { Router } from "express";
import { authenticate } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { asyncHandler } from "../../utils/asyncHandler";
import { updateProfileSchema } from "./users.schemas";
import { getMyProfile, updateMyProfile } from "./users.service";

export const usersRouter = Router();

usersRouter.use(authenticate);

usersRouter.get(
  "/me",
  asyncHandler(async (req, res) => {
    const profile = await getMyProfile(req.authUser!.userId);
    res.json(profile);
  })
);

usersRouter.patch(
  "/me",
  validate(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const profile = await updateMyProfile(req.authUser!.userId, req.body);
    res.json(profile);
  })
);
