import { z } from "zod";

export const verifyCaptchaSchema = z.object({
  challengeId: z.string().uuid(),
  answer: z.string().min(1).max(32)
});
