import { OtpPurpose, User, UserRole } from "@prisma/client";
import { env } from "../../config/env";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/appError";
import { sha256 } from "../../utils/crypto";
import { parseExpiresToDate, signAccessToken, signRefreshToken, verifyRefreshToken } from "../../utils/jwt";
import { generateOtpCode } from "../../utils/otp";
import { comparePassword, hashPassword } from "../../utils/password";
import { sanitizeUser } from "../../utils/user";

const OTP_PURPOSE_LOGIN = OtpPurpose.LOGIN;
const OTP_PURPOSE_SIGNUP = OtpPurpose.SIGNUP;

interface IssueTokenResult {
  accessToken: string;
  refreshToken: string;
}

const issueTokens = async (user: User): Promise<IssueTokenResult> => {
  const accessToken = signAccessToken(user.id, user.role);
  const refreshToken = signRefreshToken(user.id, user.role);
  const tokenHash = sha256(refreshToken);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: parseExpiresToDate(env.JWT_REFRESH_EXPIRES_IN)
    }
  });

  return { accessToken, refreshToken };
};

const ensureOtpCooldown = async (phone: string, purpose: OtpPurpose): Promise<void> => {
  const latestOtp = await prisma.otpCode.findFirst({
    where: { phone, purpose },
    orderBy: { createdAt: "desc" }
  });

  if (!latestOtp) {
    return;
  }

  const elapsedSeconds = Math.floor((Date.now() - latestOtp.createdAt.getTime()) / 1000);
  if (elapsedSeconds < env.OTP_RESEND_COOLDOWN_SECONDS) {
    throw new AppError(
      `OTP was sent recently. Please retry after ${env.OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds} seconds`,
      429
    );
  }
};

const createOtpCode = async (phone: string, purpose: OtpPurpose, userId?: string): Promise<string> => {
  await ensureOtpCooldown(phone, purpose);
  const code = generateOtpCode();
  const expiresAt = new Date(Date.now() + env.OTP_EXPIRES_MINUTES * 60 * 1000);

  await prisma.otpCode.create({
    data: {
      phone,
      code,
      purpose,
      userId,
      expiresAt
    }
  });

  return code;
};

export const signup = async (input: {
  phone: string;
  password: string;
  fullName?: string;
  email?: string;
  role?: UserRole;
}) => {
  const existingUser = await prisma.user.findFirst({
    where: {
      OR: [{ phone: input.phone }, ...(input.email ? [{ email: input.email }] : [])]
    }
  });

  if (existingUser) {
    throw new AppError("Phone or email already registered", 409);
  }

  const passwordHash = await hashPassword(input.password);
  const user = await prisma.user.create({
    data: {
      phone: input.phone,
      passwordHash,
      fullName: input.fullName,
      email: input.email,
      role: input.role ?? UserRole.USER
    }
  });

  const otpCode = await createOtpCode(user.phone, OTP_PURPOSE_SIGNUP, user.id);

  return {
    user: sanitizeUser(user),
    otpRequired: true,
    otpPurpose: OTP_PURPOSE_SIGNUP,
    otpDebugCode: env.NODE_ENV === "development" ? otpCode : undefined
  };
};

export const login = async (input: { phone: string; password: string; useOtp: boolean }) => {
  const user = await prisma.user.findUnique({
    where: { phone: input.phone }
  });

  if (!user) {
    throw new AppError("Invalid phone or password", 401);
  }

  const isPasswordValid = await comparePassword(input.password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError("Invalid phone or password", 401);
  }

  if (input.useOtp) {
    const otpCode = await createOtpCode(user.phone, OTP_PURPOSE_LOGIN, user.id);
    return {
      otpRequired: true,
      otpPurpose: OTP_PURPOSE_LOGIN,
      otpDebugCode: env.NODE_ENV === "development" ? otpCode : undefined
    };
  }

  const tokens = await issueTokens(user);
  return {
    user: sanitizeUser(user),
    ...tokens
  };
};

export const requestOtp = async (input: { phone: string; purpose: OtpPurpose }) => {
  const user = await prisma.user.findUnique({
    where: { phone: input.phone }
  });
  const otpCode = await createOtpCode(input.phone, input.purpose, user?.id);

  return {
    message: "OTP sent",
    expiresInMinutes: env.OTP_EXPIRES_MINUTES,
    otpDebugCode: env.NODE_ENV === "development" ? otpCode : undefined
  };
};

export const verifyOtp = async (input: { phone: string; purpose: OtpPurpose; code: string }) => {
  const otp = await prisma.otpCode.findFirst({
    where: {
      phone: input.phone,
      purpose: input.purpose,
      consumedAt: null
    },
    orderBy: { createdAt: "desc" }
  });

  if (!otp) {
    throw new AppError("OTP not found", 404);
  }

  if (otp.expiresAt.getTime() < Date.now()) {
    throw new AppError("OTP expired", 400);
  }

  if (otp.attempts >= env.OTP_MAX_ATTEMPTS) {
    throw new AppError("OTP max attempts reached", 429);
  }

  if (otp.code !== input.code) {
    await prisma.otpCode.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } }
    });
    throw new AppError("Invalid OTP", 400);
  }

  const updatedOtp = await prisma.otpCode.update({
    where: { id: otp.id },
    data: { consumedAt: new Date() }
  });

  const user = await prisma.user.findUnique({
    where: { phone: input.phone }
  });

  if (!user) {
    return {
      verified: true,
      purpose: input.purpose,
      otpId: updatedOtp.id
    };
  }

  if (input.purpose === OtpPurpose.SIGNUP && !user.isVerified) {
    await prisma.user.update({
      where: { id: user.id },
      data: { isVerified: true }
    });
  }

  if (input.purpose === OtpPurpose.LOGIN || input.purpose === OtpPurpose.SIGNUP) {
    const tokens = await issueTokens(user);
    return {
      verified: true,
      purpose: input.purpose,
      user: sanitizeUser(user),
      ...tokens
    };
  }

  return {
    verified: true,
    purpose: input.purpose
  };
};

export const refreshAccessToken = async (refreshToken: string) => {
  const payload = verifyRefreshToken(refreshToken);
  const tokenHash = sha256(refreshToken);

  const persistedToken = await prisma.refreshToken.findFirst({
    where: {
      tokenHash,
      revokedAt: null,
      expiresAt: {
        gt: new Date()
      }
    },
    include: {
      user: true
    }
  });

  if (!persistedToken || persistedToken.userId !== payload.sub) {
    throw new AppError("Refresh token is invalid or revoked", 401);
  }

  await prisma.refreshToken.update({
    where: { id: persistedToken.id },
    data: { revokedAt: new Date() }
  });

  const tokens = await issueTokens(persistedToken.user);
  return {
    user: sanitizeUser(persistedToken.user),
    ...tokens
  };
};

export const logout = async (refreshToken: string): Promise<void> => {
  const tokenHash = sha256(refreshToken);
  await prisma.refreshToken.updateMany({
    where: {
      tokenHash,
      revokedAt: null
    },
    data: {
      revokedAt: new Date()
    }
  });
};
