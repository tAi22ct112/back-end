import { OtpPurpose, UserRole } from "@prisma/client";
import { z } from "zod";

const phoneRegex = /^[0-9+\-() ]{8,20}$/;

export const signupSchema = z.object({
  phone: z.string().regex(phoneRegex, "Invalid phone number"),
  password: z.string().min(8).max(100),
  fullName: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  role: z
    .nativeEnum(UserRole)
    .optional()
    .default(UserRole.USER)
    .refine((value) => value === UserRole.USER || value === UserRole.RESCUER, {
      message: "Only USER or RESCUER role can be selected during signup"
    })
});

export const loginSchema = z.object({
  phone: z.string().regex(phoneRegex, "Invalid phone number"),
  password: z.string().min(8).max(100),
  useOtp: z.boolean().optional().default(true)
});

export const otpRequestSchema = z.object({
  phone: z.string().regex(phoneRegex, "Invalid phone number"),
  purpose: z.nativeEnum(OtpPurpose)
});

export const otpVerifySchema = z.object({
  phone: z.string().regex(phoneRegex, "Invalid phone number"),
  purpose: z.nativeEnum(OtpPurpose),
  code: z.string().length(6)
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(20)
});
