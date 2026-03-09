import { z } from "zod";

export const listNewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  region: z.string().max(120).optional(),
  categoryId: z.string().cuid().optional(),
  search: z.string().max(120).optional()
});

export const newsIdParamSchema = z.object({
  id: z.string().cuid()
});

export const createNewsSchema = z.object({
  title: z.string().min(5).max(255),
  summary: z.string().max(500).optional(),
  content: z.string().min(10),
  imageUrl: z.string().url().optional(),
  region: z.string().max(120).optional(),
  categoryId: z.string().cuid().optional(),
  isPublished: z.boolean().optional().default(true),
  publishedAt: z.string().datetime().optional()
});

export const updateNewsSchema = createNewsSchema.partial();

export const createCategorySchema = z.object({
  name: z.string().min(2).max(120)
});
