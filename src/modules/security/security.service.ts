import crypto from "crypto";
import { SosSeverity } from "@prisma/client";
import { env } from "../../config/env";
import { prisma } from "../../lib/prisma";
import { distanceKm } from "../../utils/geo";

type CaptchaChallengeRecord = {
  challengeId: string;
  userId: string;
  answer: string;
  question: string;
  expiresAt: number;
};

type SosSpamInput = {
  latitude: number;
  longitude: number;
  locationAccuracyMeters?: number;
  message?: string;
  severity: SosSeverity;
  peopleCount?: number;
  injuryStatus?: string;
};

type SosSpamContext = {
  userId: string;
  ip?: string;
};

const captchaStore = new Map<string, CaptchaChallengeRecord>();
const ipRequestStore = new Map<string, number[]>();
const MAX_LOCATION_ACCURACY_FOR_COMPARISON_METERS = 80;

const CAPTCHA_SWEEP_INTERVAL_MS = 30_000;
let lastCaptchaSweepAt = 0;

const now = () => Date.now();

const maybeSweepCaptchaStore = () => {
  const current = now();
  if (current - lastCaptchaSweepAt < CAPTCHA_SWEEP_INTERVAL_MS) return;
  lastCaptchaSweepAt = current;

  for (const [key, record] of captchaStore.entries()) {
    if (record.expiresAt <= current) {
      captchaStore.delete(key);
    }
  }
};

const normalizeAnswer = (value: string) => value.trim().replace(/\s+/g, "");

const addIpRequest = (ip?: string) => {
  if (!ip) return;
  const current = now();
  const previous = ipRequestStore.get(ip) ?? [];
  const recent = previous.filter((ts) => current - ts <= 5 * 60 * 1000);
  recent.push(current);
  ipRequestStore.set(ip, recent);
};

const countRecentIpRequests = (ip?: string) => {
  if (!ip) return 0;
  const current = now();
  const previous = ipRequestStore.get(ip) ?? [];
  const recent = previous.filter((ts) => current - ts <= 5 * 60 * 1000);
  ipRequestStore.set(ip, recent);
  return recent.length;
};

const generateMathChallenge = () => {
  const a = Math.floor(Math.random() * 20) + 1;
  const b = Math.floor(Math.random() * 20) + 1;
  const c = Math.floor(Math.random() * 10) + 1;
  const question = `${a} + ${b} - ${c} = ?`;
  const answer = String(a + b - c);
  return { question, answer };
};

export const createCaptchaChallenge = (userId: string) => {
  maybeSweepCaptchaStore();

  const { question, answer } = generateMathChallenge();
  const challengeId = crypto.randomUUID();
  const expiresAt = now() + env.CAPTCHA_TTL_SECONDS * 1000;

  captchaStore.set(challengeId, {
    challengeId,
    userId,
    answer,
    question,
    expiresAt
  });

  return {
    challengeId,
    question,
    expiresInSeconds: env.CAPTCHA_TTL_SECONDS
  };
};

export const verifyCaptchaChallenge = (userId: string, challengeId: string, answer: string) => {
  maybeSweepCaptchaStore();

  const record = captchaStore.get(challengeId);
  if (!record) {
    return {
      ok: false,
      reason: "Challenge not found or expired"
    };
  }

  if (record.userId !== userId) {
    return {
      ok: false,
      reason: "Challenge does not belong to user"
    };
  }

  if (record.expiresAt <= now()) {
    captchaStore.delete(challengeId);
    return {
      ok: false,
      reason: "Challenge expired"
    };
  }

  const isValid = normalizeAnswer(answer) === normalizeAnswer(record.answer);
  if (!isValid) {
    return {
      ok: false,
      reason: "Invalid answer"
    };
  }

  captchaStore.delete(challengeId);
  return {
    ok: true
  };
};

const messageLooksSpammy = (message?: string) => {
  if (!message) return false;
  const normalized = message.trim().toLowerCase();
  if (!normalized) return true;
  if (normalized.length < 6) return true;
  if (/^(test|spam|aaa+|bbb+|123+|abc+)$/.test(normalized)) return true;
  const uniqueChars = new Set(normalized.split("")).size;
  return uniqueChars <= 3;
};

const normalizeLocationAccuracyMeters = (value?: number | null) => {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_LOCATION_ACCURACY_FOR_COMPARISON_METERS, Number(value)));
};

const resolveEffectiveComparisonRadiusKm = (currentAccuracyMeters?: number | null, existingAccuracyMeters?: number | null) => {
  const combinedMeters = normalizeLocationAccuracyMeters(currentAccuracyMeters) + normalizeLocationAccuracyMeters(existingAccuracyMeters);
  return Math.max(env.SOS_DEDUP_RADIUS_METERS / 1000, combinedMeters / 1000);
};

export const assessSosSpamRisk = async (context: SosSpamContext, input: SosSpamInput) => {
  const reasons: string[] = [];
  let score = 0;

  addIpRequest(context.ip);
  const ipRequests = countRecentIpRequests(context.ip);
  if (ipRequests >= 15) {
    score += 30;
    reasons.push("High request volume from same IP");
  } else if (ipRequests >= 8) {
    score += 12;
    reasons.push("Frequent requests from same IP");
  }

  const recentRows = await prisma.sosEvent.findMany({
    where: {
      userId: context.userId,
      createdAt: {
        gt: new Date(Date.now() - 24 * 60 * 60 * 1000)
      }
    },
    orderBy: {
      createdAt: "desc"
    },
    take: 20,
      select: {
        latitude: true,
        longitude: true,
        locationAccuracyMeters: true,
        createdAt: true,
        severity: true
      }
  });

  if (recentRows.length >= 6) {
    score += 25;
    reasons.push("Too many SOS in last 24h");
  } else if (recentRows.length >= 3) {
    score += 10;
    reasons.push("Multiple SOS in last 24h");
  }

  const latest = recentRows[0];
  if (latest) {
    const diffMs = Date.now() - latest.createdAt.getTime();
    if (diffMs <= 60_000) {
      score += 40;
      reasons.push("Repeated SOS within 60s");
    } else if (diffMs <= 3 * 60_000) {
      score += 20;
      reasons.push("Repeated SOS within 3 minutes");
    }
  }

  const nearDuplicates = recentRows.filter((row) => {
    const d = distanceKm(input.latitude, input.longitude, row.latitude, row.longitude);
    const effectiveRadiusKm = resolveEffectiveComparisonRadiusKm(input.locationAccuracyMeters, row.locationAccuracyMeters);
    return d <= effectiveRadiusKm && Date.now() - row.createdAt.getTime() <= 30 * 60 * 1000;
  });
  if (nearDuplicates.length >= 2) {
    score += 25;
    reasons.push("Repeated same-location SOS");
  }

  const recentCritical = recentRows.filter((row) => {
    const ageMs = Date.now() - row.createdAt.getTime();
    return ageMs <= 60 * 60 * 1000 && row.severity === SosSeverity.CRITICAL;
  }).length;
  if (input.severity === SosSeverity.CRITICAL && recentCritical >= 2) {
    score += 20;
    reasons.push("Frequent CRITICAL SOS");
  }

  if (messageLooksSpammy(input.message)) {
    score += 12;
    reasons.push("Low quality emergency message");
  }

  if (input.peopleCount && input.peopleCount > 100) {
    score += 15;
    reasons.push("Unusual people count");
  }

  if (!input.injuryStatus && input.severity === SosSeverity.CRITICAL) {
    score += 8;
    reasons.push("CRITICAL without injury details");
  }

  const requiresCaptcha = env.CAPTCHA_ENABLED && score >= env.SPAM_SCORE_CAPTCHA_THRESHOLD;
  const blocked = score >= env.SPAM_SCORE_BLOCK_THRESHOLD;

  return {
    score,
    reasons,
    requiresCaptcha,
    blocked
  };
};
