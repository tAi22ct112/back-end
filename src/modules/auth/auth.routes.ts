import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { validate } from "../../middlewares/validate";
import { loginSchema, otpRequestSchema, otpVerifySchema, refreshTokenSchema, signupSchema } from "./auth.schemas";
import { login, logout, refreshAccessToken, requestOtp, signup, verifyOtp } from "./auth.service";

export const authRouter = Router();

authRouter.post(
  "/signup",
  validate(signupSchema),
  asyncHandler(async (req, res) => {
    const result = await signup(req.body);
    res.status(201).json(result);
  })
);

authRouter.post(
  "/login",
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const result = await login(req.body);
    res.json(result);
  })
);

authRouter.post(
  "/otp/request",
  validate(otpRequestSchema),
  asyncHandler(async (req, res) => {
    const result = await requestOtp(req.body);
    res.json(result);
  })
);

authRouter.post(
  "/otp/verify",
  validate(otpVerifySchema),
  asyncHandler(async (req, res) => {
    const result = await verifyOtp(req.body);
    res.json(result);
  })
);

authRouter.post(
  "/refresh",
  validate(refreshTokenSchema),
  asyncHandler(async (req, res) => {
    const result = await refreshAccessToken(req.body.refreshToken);
    res.json(result);
  })
);

authRouter.post(
  "/logout",
  validate(refreshTokenSchema),
  asyncHandler(async (req, res) => {
    await logout(req.body.refreshToken);
    res.status(204).send();
  })
);
