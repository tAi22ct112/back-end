import { Router } from "express";
import { authenticate } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { asyncHandler } from "../../utils/asyncHandler";
import { verifyCaptchaSchema } from "./security.schemas";
import { createCaptchaChallenge, verifyCaptchaChallenge } from "./security.service";

export const securityRouter = Router();
securityRouter.use(authenticate);

securityRouter.get(
  "/captcha",
  asyncHandler(async (req, res) => {
    const challenge = createCaptchaChallenge(req.authUser!.userId);
    res.json(challenge);
  })
);

securityRouter.post(
  "/captcha/verify",
  validate(verifyCaptchaSchema),
  asyncHandler(async (req, res) => {
    const result = verifyCaptchaChallenge(req.authUser!.userId, req.body.challengeId, req.body.answer);
    if (!result.ok) {
      res.status(400).json({
        message: "CAPTCHA_INVALID",
        details: {
          reason: result.reason ?? "Invalid captcha answer"
        }
      });
      return;
    }

    res.json({
      verified: true
    });
  })
);
