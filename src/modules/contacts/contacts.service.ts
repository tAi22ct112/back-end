import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/appError";

export const listContacts = async (userId: string) => {
  return prisma.emergencyContact.findMany({
    where: { userId },
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }]
  });
};

export const createContact = async (
  userId: string,
  input: { name: string; phone: string; relation?: string; priority: number }
) => {
  return prisma.emergencyContact.create({
    data: {
      userId,
      name: input.name,
      phone: input.phone,
      relation: input.relation,
      priority: input.priority
    }
  });
};

export const updateContact = async (
  userId: string,
  contactId: string,
  input: { name?: string; phone?: string; relation?: string; priority?: number }
) => {
  const existing = await prisma.emergencyContact.findUnique({
    where: { id: contactId }
  });

  if (!existing || existing.userId !== userId) {
    throw new AppError("Contact not found", 404);
  }

  return prisma.emergencyContact.update({
    where: { id: contactId },
    data: input
  });
};

export const deleteContact = async (userId: string, contactId: string) => {
  const existing = await prisma.emergencyContact.findUnique({
    where: { id: contactId }
  });

  if (!existing || existing.userId !== userId) {
    throw new AppError("Contact not found", 404);
  }

  await prisma.emergencyContact.delete({
    where: { id: contactId }
  });
};
