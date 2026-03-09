import { z } from "zod";

const phoneRegex = /^[0-9+\-() ]{8,20}$/;

export const createContactSchema = z.object({
  name: z.string().min(2).max(120),
  phone: z.string().regex(phoneRegex, "Invalid phone number"),
  relation: z.string().max(120).optional(),
  priority: z.coerce.number().int().min(1).max(10).optional().default(1)
});

export const updateContactSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  phone: z.string().regex(phoneRegex, "Invalid phone number").optional(),
  relation: z.string().max(120).optional(),
  priority: z.coerce.number().int().min(1).max(10).optional()
});

export const contactIdParamSchema = z.object({
  id: z.string().cuid()
});
