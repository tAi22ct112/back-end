import { NextFunction, Request, Response } from "express";
import { UserRole } from "@prisma/client";
import { AppError } from "../utils/appError";
import { verifyAccessToken } from "../utils/jwt";

export const authenticate = (req: Request, _res: Response, next: NextFunction): void => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    next(new AppError("Missing access token", 401));
    return;
  }

  const token = authHeader.slice(7);
  const payload = verifyAccessToken(token);

  req.authUser = {
    userId: payload.sub,
    role: payload.role
  };
  next();
};

export const authorizeRoles =
  (...allowedRoles: UserRole[]) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(new AppError("Unauthorized", 401));
      return;
    }

    if (!allowedRoles.includes(req.authUser.role)) {
      next(new AppError("Forbidden", 403));
      return;
    }
    next();
  };
