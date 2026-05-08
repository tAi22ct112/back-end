import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const toBoolean = (value: string | undefined, fallback: boolean) => {
  if (value === undefined) return fallback;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return fallback;
};

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
  OTP_EXPIRES_MINUTES: z.coerce.number().int().positive().default(5),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().positive().default(60),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  PUBLIC_BASE_URL: z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
  }, z.string().url().optional()),
  CAPTCHA_ENABLED: z.string().optional(),
  CAPTCHA_TTL_SECONDS: z.coerce.number().int().positive().default(300),
  SPAM_SCORE_CAPTCHA_THRESHOLD: z.coerce.number().int().min(0).max(200).default(45),
  SPAM_SCORE_BLOCK_THRESHOLD: z.coerce.number().int().min(0).max(200).default(90),
  SOS_DEDUP_RADIUS_METERS: z.coerce.number().min(5).max(1000).default(10)
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid environment variables", parsedEnv.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsedEnv.data,
  CAPTCHA_ENABLED: toBoolean(parsedEnv.data.CAPTCHA_ENABLED, true),
  SOS_DEDUP_RADIUS_KM: parsedEnv.data.SOS_DEDUP_RADIUS_METERS / 1000
};
