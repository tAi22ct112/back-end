export const getPagination = (rawLimit?: string, rawPage?: string): { limit: number; page: number; skip: number } => {
  const limit = Math.min(Math.max(Number(rawLimit) || 20, 1), 100);
  const page = Math.max(Number(rawPage) || 1, 1);
  const skip = (page - 1) * limit;
  return { limit, page, skip };
};
