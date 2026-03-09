import { UserRole } from "@prisma/client";
import { Router } from "express";
import { authenticate, authorizeRoles } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { asyncHandler } from "../../utils/asyncHandler";
import {
  createCategorySchema,
  createNewsSchema,
  listNewsQuerySchema,
  newsIdParamSchema,
  updateNewsSchema
} from "./news.schemas";
import {
  createNewsCategory,
  createNewsPost,
  getNewsById,
  listNews,
  listNewsCategories,
  updateNewsPost
} from "./news.service";

export const newsRouter = Router();

newsRouter.get(
  "/",
  validate(listNewsQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const data = await listNews(req.query as Record<string, string>);
    res.json(data);
  })
);

newsRouter.get(
  "/categories",
  asyncHandler(async (_req, res) => {
    const categories = await listNewsCategories();
    res.json(categories);
  })
);

newsRouter.get(
  "/:id",
  validate(newsIdParamSchema, "params"),
  asyncHandler(async (req, res) => {
    const post = await getNewsById(String(req.params.id));
    res.json(post);
  })
);

newsRouter.post(
  "/",
  authenticate,
  authorizeRoles(UserRole.ADMIN),
  validate(createNewsSchema),
  asyncHandler(async (req, res) => {
    const post = await createNewsPost(req.authUser!.userId, req.body);
    res.status(201).json(post);
  })
);

newsRouter.patch(
  "/:id",
  authenticate,
  authorizeRoles(UserRole.ADMIN),
  validate(newsIdParamSchema, "params"),
  validate(updateNewsSchema),
  asyncHandler(async (req, res) => {
    const post = await updateNewsPost(String(req.params.id), req.body);
    res.json(post);
  })
);

newsRouter.post(
  "/categories",
  authenticate,
  authorizeRoles(UserRole.ADMIN),
  validate(createCategorySchema),
  asyncHandler(async (req, res) => {
    const category = await createNewsCategory(req.body.name);
    res.status(201).json(category);
  })
);
