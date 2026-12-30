import { Router } from "express";
import { z } from "zod";
import { Prisma } from "../../generator/prisma/client.js";
import prisma from "../../lib/prisma.js";
import categoryOptions from "../../data/categoryOptions.js";
import { asyncHandler } from "../../lib/http.js";
import { activeSubscriptionWhere } from "../../lib/premium.js";
import { isAdBoostActive } from "../../lib/entitlements.js";
import { validate } from "../middleware/validate.middleware.js";
import { searchRateLimit } from "../middleware/rate-limit.middleware.js";
import {
  SEARCH_MAX_AD_RANK_POOL,
  SEARCH_MAX_PAGE_SIZE,
  SEARCH_MAX_STORE_COMBINE_POOL,
  clampSearchLimit,
  paginateSlice,
} from "../../lib/search-limits.js";

const router = Router();

const emptyToUndefined = (value: unknown) => {
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value;
};

const optionalText = z.preprocess(
  emptyToUndefined,
  z.string().trim().min(1).max(120).optional(),
);

const optionalNumber = z.preprocess(
  emptyToUndefined,
  z.coerce.number().finite().min(0).optional(),
);

const searchSchema = z.object({
  q: optionalText,
  category: optionalText,
  subcategory: optionalText,
  country: optionalText,
  region: optionalText,
  city: optionalText,
  minPrice: optionalNumber,
  maxPrice: optionalNumber,
  sort: z
    .enum(["newest", "oldest", "price_asc", "price_desc", "views"])
    .default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(SEARCH_MAX_PAGE_SIZE)
    .default(12)
    .transform(clampSearchLimit),
});

type SearchQuery = z.infer<typeof searchSchema>;

type PublicAd = {
  id: number;
  createdAt: Date;
  featuredActive: boolean;
  boostedActive: boolean;
  price: string;
  [key: string]: unknown;
};

type PublicStore = {
  id: number;
  userId: number;
  username: string;
  storeName: string;
  selectedCountry: string;
  selectedCity: string;
  description: string;
  categories: string[];
  image: string | null;
  createdAt: Date;
};

type CombinedResult =
  | { kind: "ad"; createdAt: Date; ad: PublicAd }
  | { kind: "store"; createdAt: Date; store: PublicStore };

const categoryNames = async (
  category?: string,
  subcategory?: string,
) => {
  const names = new Set<string>();

  if (subcategory) names.add(subcategory);

  if (category) {
    names.add(category);

    for (const group of categoryOptions) {
      if (group.value === category) {
        group.items.forEach((item) => names.add(item));
      }
    }

    const record = await prisma.category.findFirst({
      where: {
        OR: [{ name: category }, { slug: category }],
      },
      include: {
        children: {
          select: { name: true, slug: true },
        },
      },
    });

    if (record) {
      names.add(record.name);
      names.add(record.slug);

      record.children.forEach((child) => {
        names.add(child.name);
        names.add(child.slug);
      });
    }
  }

  return [...names];
};

const searchWords = (query?: string) =>
  (query ?? "")
    .split(/\s+/)
    .map((word) => word.trim())
    .filter(Boolean)
    .slice(0, 8);

type RankedAdRow = Prisma.AdsGetPayload<{
  include: {
    users: {
      select: {
        subscriptions: {
          include: { plan: true };
        };
      };
    };
  };
}>;

const buildAdsWhere = (
  query: SearchQuery,
  names: string[],
  words: string[],
): Prisma.AdsWhereInput => ({
    isActive: true,
    isDeleted: false,
    images: { isEmpty: false },
    users: {
      isActive: true,
      deletedAt: null,
    },
    ...(query.country ? { selectedCountry: query.country } : {}),
    ...(query.city ? { selectedCity: query.city } : {}),
    ...(query.region
      ? {
          OR: [
            { selectedRegion: query.region },
            { selectedCountry: query.region },
          ],
        }
      : {}),
    ...(names.length > 0 ? { category: { in: names } } : {}),
    ...(query.minPrice !== undefined || query.maxPrice !== undefined
      ? {
          price: {
            ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
            ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
          },
        }
      : {}),
    ...(words.length > 0
      ? {
          AND: words.map((word) => ({
            OR: [
              {
                adName: {
                  contains: word,
                  mode: "insensitive" as const,
                },
              },
              {
                description: {
                  contains: word,
                  mode: "insensitive" as const,
                },
              },
              {
                category: {
                  contains: word,
                  mode: "insensitive" as const,
                },
              },
            ],
          })),
        }
      : {}),
});

const adPoolOrderBy = (sort: SearchQuery["sort"]): Prisma.AdsOrderByWithRelationInput => {
  switch (sort) {
    case "oldest":
      return { createdAt: "asc" };
    case "price_asc":
      return { price: "asc" };
    case "price_desc":
      return { price: "desc" };
    case "views":
      return { views: "desc" };
    case "newest":
    default:
      return { createdAt: "desc" };
  }
};

const rankAdsInMemory = (ads: RankedAdRow[], sort: SearchQuery["sort"]) => {
  ads.sort((a, b) => {
    const aPlan = a.users.subscriptions[0]?.plan;
    const bPlan = b.users.subscriptions[0]?.plan;
    const aBoosted = isAdBoostActive(a);
    const bBoosted = isAdBoostActive(b);

    const boostedDifference = Number(bBoosted) - Number(aBoosted);
    if (boostedDifference !== 0) {
      return boostedDifference;
    }

    const featuredDifference =
      Number(Boolean(bPlan?.featuredPlacement)) -
      Number(Boolean(aPlan?.featuredPlacement));

    if (featuredDifference !== 0) {
      return featuredDifference;
    }

    const boostDifference =
      (bBoosted ? b.boostPercent : 0) + (bPlan?.visibilityBoost ?? 0) -
      ((aBoosted ? a.boostPercent : 0) + (aPlan?.visibilityBoost ?? 0));

    if (boostDifference !== 0) {
      return boostDifference;
    }

    switch (sort) {
      case "oldest":
        return a.createdAt.getTime() - b.createdAt.getTime();

      case "price_asc":
        return Number(a.price) - Number(b.price);

      case "price_desc":
        return Number(b.price) - Number(a.price);

      case "views":
        return b.views - a.views;

      case "newest":
      default:
        return b.createdAt.getTime() - a.createdAt.getTime();
    }
  });
};

const toPublicAds = (ads: RankedAdRow[]): PublicAd[] =>
  ads.map((ad) => {
    const { mobileNumber: _mobileNumber, users, price, ...publicAd } = ad;
    return {
      ...publicAd,
      price: price.toString(),
      featuredActive:
        Boolean(users.subscriptions[0]?.plan.featuredPlacement) || isAdBoostActive(ad),
      boostedActive: isAdBoostActive(ad),
    };
  });

const adInclude = (now: Date) => ({
  users: {
    select: {
      subscriptions: {
        where: activeSubscriptionWhere(now),
        include: { plan: true },
        orderBy: { endsAt: "desc" as const },
        take: 1,
      },
    },
  },
});

const searchAdsRanked = async (query: SearchQuery) => {
  const names = await categoryNames(query.category, query.subcategory);
  const words = searchWords(query.q);
  const now = new Date();
  const where = buildAdsWhere(query, names, words);

  const [total, pool] = await Promise.all([
    prisma.ads.count({ where }),
    prisma.ads.findMany({
      where,
      orderBy: adPoolOrderBy(query.sort),
      take: SEARCH_MAX_AD_RANK_POOL,
      include: adInclude(now),
    }),
  ]);

  rankAdsInMemory(pool, query.sort);
  return { items: toPublicAds(pool), total };
};

const storeSelect = {
  id: true,
  userId: true,
  username: true,
  storeName: true,
  selectedCountry: true,
  selectedCity: true,
  description: true,
  categories: true,
  image: true,
  createdAt: true,
} as const;

const buildStoresWhere = (
  query: SearchQuery,
  names: string[],
  words: string[],
): Prisma.StoreWhereInput => ({
  isActive: true,
  isDeleted: false,
  user: {
    isActive: true,
    deletedAt: null,
  },
  ...(query.country ? { selectedCountry: query.country } : {}),
  ...(query.city ? { selectedCity: query.city } : {}),
  ...(names.length > 0 ? { categories: { hasSome: names } } : {}),
  ...(words.length > 0
    ? {
        AND: words.map((word) => ({
          OR: [
            { storeName: { contains: word, mode: "insensitive" as const } },
            { description: { contains: word, mode: "insensitive" as const } },
            { username: { contains: word, mode: "insensitive" as const } },
            { selectedCity: { contains: word, mode: "insensitive" as const } },
            { selectedCountry: { contains: word, mode: "insensitive" as const } },
            { categories: { has: word } },
          ],
        })),
      }
    : {}),
});

const storeOrderBy = (sort: SearchQuery["sort"]): Prisma.StoreOrderByWithRelationInput =>
  sort === "oldest" ? { createdAt: "asc" } : { createdAt: "desc" };

const searchStoresPaged = async (query: SearchQuery) => {
  const names = await categoryNames(query.category, query.subcategory);
  const words = searchWords(query.q);
  const where = buildStoresWhere(query, names, words);
  const limit = clampSearchLimit(query.limit);
  const skip = (query.page - 1) * limit;

  const [total, stores] = await Promise.all([
    prisma.store.count({ where }),
    prisma.store.findMany({
      where,
      select: storeSelect,
      orderBy: storeOrderBy(query.sort),
      skip,
      take: limit,
    }),
  ]);

  return { items: stores, total };
};

const searchStoresPool = async (query: SearchQuery, take: number) => {
  const names = await categoryNames(query.category, query.subcategory);
  const words = searchWords(query.q);
  const where = buildStoresWhere(query, names, words);

  const [total, items] = await Promise.all([
    prisma.store.count({ where }),
    prisma.store.findMany({
      where,
      select: storeSelect,
      orderBy: storeOrderBy(query.sort),
      take,
    }),
  ]);

  return { items, total };
};

const combineResults = (
  ads: PublicAd[],
  stores: PublicStore[],
  sort: SearchQuery["sort"],
): CombinedResult[] => {
  const adResults: CombinedResult[] = ads.map((ad) => ({
    kind: "ad",
    createdAt: ad.createdAt,
    ad,
  }));
  const storeResults: CombinedResult[] = stores.map((store) => ({
    kind: "store",
    createdAt: store.createdAt,
    store,
  }));

  if (sort === "price_asc" || sort === "price_desc" || sort === "views") {
    return [...adResults, ...storeResults];
  }

  const combined = [...adResults, ...storeResults];
  combined.sort((a, b) => {
    if (sort === "oldest") {
      return a.createdAt.getTime() - b.createdAt.getTime();
    }
    return b.createdAt.getTime() - a.createdAt.getTime();
  });
  return combined;
};

router.get(
  "/search/ads",
  searchRateLimit,
  validate({ query: searchSchema }),
  asyncHandler(async (req, res) => {
    const query = req.input?.query as SearchQuery;
    const limit = clampSearchLimit(query.limit);
    const { items, total } = await searchAdsRanked(query);

    res.status(200).json({
      ads: paginateSlice(items, query.page, limit),
      total,
      page: query.page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  }),
);

router.get(
  "/search/stores",
  searchRateLimit,
  validate({ query: searchSchema }),
  asyncHandler(async (req, res) => {
    const query = req.input?.query as SearchQuery;
    const limit = clampSearchLimit(query.limit);
    const { items, total } = await searchStoresPaged(query);

    res.status(200).json({
      stores: items,
      total,
      page: query.page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  }),
);

router.get(
  "/search",
  searchRateLimit,
  validate({ query: searchSchema }),
  asyncHandler(async (req, res) => {
    const query = req.input?.query as SearchQuery;
    const limit = clampSearchLimit(query.limit);
    const [adsRanked, storesPool] = await Promise.all([
      searchAdsRanked(query),
      searchStoresPool(query, SEARCH_MAX_STORE_COMBINE_POOL),
    ]);
    const results = combineResults(adsRanked.items, storesPool.items, query.sort);
    const total = adsRanked.total + storesPool.total;

    res.status(200).json({
      results: paginateSlice(results, query.page, limit),
      total,
      adsTotal: adsRanked.total,
      storesTotal: storesPool.total,
      page: query.page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  }),
);

export default router;
