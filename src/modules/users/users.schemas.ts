import { z } from "zod";

export const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  address: z.string().min(3).max(255).optional(),
  bloodType: z.string().max(10).optional(),
  avatarUrl: z.string().url().optional()
});
