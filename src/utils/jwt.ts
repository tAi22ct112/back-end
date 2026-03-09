import jwt from "jsonwebtoken";
import { UserRole } from "@prisma/client";
import { env } from "../config/env";
import { AppError } from "./appError";

type TokenKind = "access" | "refresh";

export interface AuthTokenPayload extends jwt.JwtPayload {
  sub: string;
  role: UserRole;
  tokenType: TokenKind;
}

export const signAccessToken = (userId: string, role: UserRole): string => {
  return jwt.sign({ role, tokenType: "access" }, env.JWT_ACCESS_SECRET, {
    subject: userId,
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions["expiresIn"]
  });
};

export const signRefreshToken = (userId: string, role: UserRole): string => {
  return jwt.sign({ role, tokenType: "refresh" }, env.JWT_REFRESH_SECRET, {
    subject: userId,
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions["expiresIn"]
  });
};

export const verifyAccessToken = (token: string): AuthTokenPayload => {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthTokenPayload;
    if (decoded.tokenType !== "access") {
      throw new AppError("Invalid token type", 401);
    }
    return decoded;
  } catch {
    throw new AppError("Invalid or expired access token", 401);
  }
};

export const verifyRefreshToken = (token: string): AuthTokenPayload => {
  try {
    const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as AuthTokenPayload;
    if (decoded.tokenType !== "refresh") {
      throw new AppError("Invalid token type", 401);
    }
    return decoded;
  } catch {
    throw new AppError("Invalid or expired refresh token", 401);
  }
};

export const parseExpiresToDate = (expiresIn: string): Date => {
  const match = /^(\d+)([smhd])$/.exec(expiresIn.trim());
  if (!match) {
    // fallback for unsupported format
    return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  }

  const amount = Number(match[1]);
  const unit = match[2];
  const multiplier: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000
  };
  return new Date(Date.now() + amount * multiplier[unit]);
};
