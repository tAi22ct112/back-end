import { NextFunction, Request, Response } from "express";
import { AnyZodObject, ZodError } from "zod";
import { AppError } from "../utils/appError";

type Source = "body" | "query" | "params";

export const validate =
  (schema: AnyZodObject, source: Source = "body") =>
  (req: Request, _res: Response, next: NextFunction): void => {
    try {
      req[source] = schema.parse(req[source]);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        next(new AppError("Validation failed", 400, error.flatten()));
        return;
      }
      next(error);
    }
  };
