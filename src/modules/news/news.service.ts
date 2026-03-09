import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/appError";
import { getPagination } from "../../utils/pagination";

export const listNews = async (query: {
  page?: string;
  limit?: string;
  region?: string;
  categoryId?: string;
  search?: string;
}) => {
  const { limit, page, skip } = getPagination(query.limit, query.page);

  const whereClause = {
    isPublished: true,
    ...(query.region ? { region: query.region } : {}),
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.search
      ? {
          OR: [
            { title: { contains: query.search, mode: "insensitive" as const } },
            { summary: { contains: query.search, mode: "insensitive" as const } },
            { content: { contains: query.search, mode: "insensitive" as const } }
          ]
        }
      : {})
  };

  const [items, total] = await Promise.all([
    prisma.newsPost.findMany({
      where: whereClause,
      include: {
        category: true
      },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      skip,
      take: limit
    }),
    prisma.newsPost.count({
      where: whereClause
    })
  ]);

  return {
    items,
    total,
    page,
    limit
  };
};

export const getNewsById = async (id: string) => {
  const post = await prisma.newsPost.findUnique({
    where: { id },
    include: {
      category: true
    }
  });
  if (!post || !post.isPublished) {
    throw new AppError("News not found", 404);
  }
  return post;
};

export const listNewsCategories = async () => {
  return prisma.newsCategory.findMany({
    orderBy: { name: "asc" }
  });
};

export const createNewsPost = async (
  authorId: string,
  input: {
    title: string;
    summary?: string;
    content: string;
    imageUrl?: string;
    region?: string;
    categoryId?: string;
    isPublished: boolean;
    publishedAt?: string;
  }
) => {
  if (input.categoryId) {
    const category = await prisma.newsCategory.findUnique({
      where: { id: input.categoryId }
    });
    if (!category) {
      throw new AppError("Category not found", 404);
    }
  }

  return prisma.newsPost.create({
    data: {
      title: input.title,
      summary: input.summary,
      content: input.content,
      imageUrl: input.imageUrl,
      region: input.region,
      categoryId: input.categoryId,
      isPublished: input.isPublished,
      publishedAt: input.publishedAt ? new Date(input.publishedAt) : new Date(),
      authorId
    }
  });
};

export const updateNewsPost = async (
  newsId: string,
  input: {
    title?: string;
    summary?: string;
    content?: string;
    imageUrl?: string;
    region?: string;
    categoryId?: string;
    isPublished?: boolean;
    publishedAt?: string;
  }
) => {
  const existing = await prisma.newsPost.findUnique({
    where: { id: newsId }
  });
  if (!existing) {
    throw new AppError("News not found", 404);
  }

  if (input.categoryId) {
    const category = await prisma.newsCategory.findUnique({
      where: { id: input.categoryId }
    });
    if (!category) {
      throw new AppError("Category not found", 404);
    }
  }

  return prisma.newsPost.update({
    where: { id: newsId },
    data: {
      ...input,
      ...(input.publishedAt ? { publishedAt: new Date(input.publishedAt) } : {})
    }
  });
};

export const createNewsCategory = async (name: string) => {
  return prisma.newsCategory.create({
    data: { name }
  });
};
