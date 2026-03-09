import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/appError";
import { sanitizeUser } from "../../utils/user";

export const getMyProfile = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId }
  });

  if (!user) {
    throw new AppError("User not found", 404);
  }
  return sanitizeUser(user);
};

export const updateMyProfile = async (
  userId: string,
  data: {
    fullName?: string;
    email?: string;
    address?: string;
    bloodType?: string;
    avatarUrl?: string;
  }
) => {
  const user = await prisma.user.update({
    where: { id: userId },
    data
  });

  return sanitizeUser(user);
};
