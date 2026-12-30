import { Router } from "express";
import { z } from "zod";
import prisma from "../../lib/prisma.js";
import { asyncHandler, HttpError } from "../../lib/http.js";
import {
  getUserEntitlements,
  requireBusinessFeature,
  requirePaidAnalytics,
} from "../../lib/entitlements.js";
import { findStoreByIdentifier } from "../../lib/stores.js";
import authMiddleware from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";

const router = Router();

router.get("/entitlements", authMiddleware, asyncHandler(async (req, res) => {
  if (!req.userId) throw new HttpError(401, "Unauthorized");
  res.status(200).json({ entitlements: await getUserEntitlements(req.userId) });
}));

router.get("/analytics/ads", authMiddleware, asyncHandler(async (req, res) => {
  if (!req.userId) throw new HttpError(401, "Unauthorized");
  await requirePaidAnalytics(req.userId);
  const ads = await prisma.ads.findMany({
    where: { userId: req.userId, isDeleted: false },
    select: {
      id: true,
      adName: true,
      views: true,
      likes: true,
      dislikes: true,
      boostedUntil: true,
      boostPercent: true,
      _count: { select: { comments: true, favorites: true, offers: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  res.status(200).json({
    ads: ads.map((ad) => ({
      id: ad.id,
      adName: ad.adName,
      views: ad.views,
      likes: ad.likes,
      dislikes: ad.dislikes,
      comments: ad._count.comments,
      favorites: ad._count.favorites,
      offers: ad._count.offers,
      boostedUntil: ad.boostedUntil,
      boostPercent: ad.boostPercent,
    })),
    totals: {
      views: ads.reduce((sum, ad) => sum + ad.views, 0),
      likes: ads.reduce((sum, ad) => sum + ad.likes, 0),
      dislikes: ads.reduce((sum, ad) => sum + ad.dislikes, 0),
      comments: ads.reduce((sum, ad) => sum + ad._count.comments, 0),
      favorites: ads.reduce((sum, ad) => sum + ad._count.favorites, 0),
    },
  });
}));

router.get("/analytics/store", authMiddleware, asyncHandler(async (req, res) => {
  if (!req.userId) throw new HttpError(401, "Unauthorized");
  await requireBusinessFeature(req.userId, "salesReports");
  const store = await prisma.store.findFirst({
    where: { userId: req.userId, isDeleted: false },
    select: { id: true, storeName: true },
  });
  if (!store) throw new HttpError(404, "Store not found");

  const [products, orders] = await Promise.all([
    prisma.storeProduct.findMany({
      where: { storeId: store.id, isDeleted: false },
      select: { id: true, title: true, price: true, quantity: true, views: true },
      orderBy: { views: "desc" },
    }),
    prisma.storeOrder.findMany({
      where: { storeId: store.id },
      include: { items: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const fulfilled = orders.filter((order) => order.status === "FULFILLED" || order.status === "CONFIRMED");
  res.status(200).json({
    store,
    products: products.map((product) => ({
      ...product,
      price: product.price.toString(),
    })),
    sales: {
      orderCount: orders.length,
      fulfilledCount: fulfilled.length,
      revenue: fulfilled.reduce((sum, order) => sum + Number(order.total), 0).toFixed(2),
      pendingCount: orders.filter((order) => order.status === "PENDING").length,
    },
    orders: orders.map((order) => ({
      id: order.id,
      status: order.status,
      total: order.total.toString(),
      createdAt: order.createdAt,
      items: order.items.map((item) => ({
        productId: item.productId,
        title: item.title,
        quantity: item.quantity,
        unitPrice: item.unitPrice.toString(),
      })),
    })),
  });
}));

const orderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().positive().max(1000),
      }),
    )
    .min(1)
    .max(50),
});

router.post("/stores/:id/orders", authMiddleware, validate({ body: orderSchema }), asyncHandler(async (req, res) => {
  if (!req.userId) throw new HttpError(401, "Unauthorized");
  const store = await findStoreByIdentifier(String(req.params.id ?? ""));
  if (!store) throw new HttpError(404, "Store not found");
  const storeId = store.id;
  const body = req.input?.body as z.infer<typeof orderSchema>;
  if (store.userId === req.userId) throw new HttpError(400, "You cannot order from your own store.");
  await requireBusinessFeature(store.userId, "orders");

  const aggregated = new Map<number, number>();
  for (const item of body.items) {
    const nextQty = (aggregated.get(item.productId) ?? 0) + item.quantity;
    if (nextQty > 1000) throw new HttpError(400, "Quantity limit exceeded");
    aggregated.set(item.productId, nextQty);
  }
  const normalizedItems = [...aggregated.entries()].map(([productId, quantity]) => ({ productId, quantity }));
  const productIds = normalizedItems.map((item) => item.productId);
  const products = await prisma.storeProduct.findMany({
    where: { id: { in: productIds }, storeId, isDeleted: false, isActive: true },
  });
  if (products.length !== productIds.length) throw new HttpError(400, "One or more products are unavailable.");

  const productMap = new Map(products.map((product) => [product.id, product]));
  let totalMinor = 0n;
  for (const item of normalizedItems) {
    const product = productMap.get(item.productId);
    if (!product) throw new HttpError(400, "Product not found");
    if (product.quantity < item.quantity) {
      throw new HttpError(409, `Insufficient inventory for ${product.title}.`);
    }
    const [whole = "0", fraction = ""] = product.price.toString().split(".");
    const unitMinor = BigInt(`${whole}${fraction.padEnd(2, "0").slice(0, 2)}`);
    totalMinor += unitMinor * BigInt(item.quantity);
  }
  const total = `${totalMinor / 100n}.${String(totalMinor % 100n).padStart(2, "0")}`;

  const order = await prisma.$transaction(async (tx) => {
    for (const item of normalizedItems) {
      const updated = await tx.storeProduct.updateMany({
        where: { id: item.productId, storeId, isDeleted: false, isActive: true, quantity: { gte: item.quantity } },
        data: { quantity: { decrement: item.quantity } },
      });
      if (updated.count !== 1) {
        throw new HttpError(409, "Insufficient inventory.");
      }
    }
    return tx.storeOrder.create({
      data: {
        storeId,
        buyerId: req.userId!,
        total,
        items: {
          create: normalizedItems.map((item) => {
            const product = productMap.get(item.productId)!;
            return {
              productId: product.id,
              title: product.title,
              unitPrice: product.price,
              quantity: item.quantity,
            };
          }),
        },
      },
      include: { items: true },
    });
  });

  res.status(201).json({
    order: {
      id: order.id,
      status: order.status,
      total: order.total.toString(),
      items: order.items,
    },
  });
}));

router.get("/stores/:id/orders", authMiddleware, asyncHandler(async (req, res) => {
  if (!req.userId) throw new HttpError(401, "Unauthorized");
  const store = await findStoreByIdentifier(String(req.params.id ?? ""), {
    includeInactiveForUserId: req.userId,
  });
  if (!store || store.userId !== req.userId) throw new HttpError(404, "Store not found");
  const storeId = store.id;
  await requireBusinessFeature(req.userId, "orders");
  const orders = await prisma.storeOrder.findMany({
    where: { storeId },
    include: { items: true, buyer: { select: { id: true, username: true } } },
    orderBy: { createdAt: "desc" },
  });
  res.status(200).json({
    orders: orders.map((order) => ({
      id: order.id,
      status: order.status,
      total: order.total.toString(),
      createdAt: order.createdAt,
      buyer: order.buyer,
      items: order.items.map((item) => ({
        productId: item.productId,
        title: item.title,
        quantity: item.quantity,
        unitPrice: item.unitPrice.toString(),
      })),
    })),
  });
}));

const statusSchema = z.object({
  status: z.enum(["PENDING", "CONFIRMED", "FULFILLED", "CANCELLED"]),
});

router.patch("/orders/:id", authMiddleware, validate({ body: statusSchema }), asyncHandler(async (req, res) => {
  if (!req.userId) throw new HttpError(401, "Unauthorized");
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new HttpError(400, "Invalid order ID");
  const body = req.input?.body as z.infer<typeof statusSchema>;
  const order = await prisma.storeOrder.findFirst({
    where: { id, store: { userId: req.userId, isDeleted: false } },
    include: { items: true },
  });
  if (!order) throw new HttpError(404, "Order not found");
  await requireBusinessFeature(req.userId, "orders");
  if (order.status === "CANCELLED") throw new HttpError(400, "This order is already cancelled.");
  if (order.status === "FULFILLED" && body.status !== "FULFILLED") {
    throw new HttpError(400, "A fulfilled order cannot change status.");
  }
  if (order.status === "CONFIRMED" && body.status === "PENDING") {
    throw new HttpError(400, "A confirmed order cannot revert to pending.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (body.status === "CANCELLED") {
      const cancelled = await tx.storeOrder.updateMany({
        where: {
          id,
          store: { userId: req.userId!, isDeleted: false },
          status: { in: ["PENDING", "CONFIRMED"] },
        },
        data: { status: "CANCELLED" },
      });
      if (cancelled.count !== 1) {
        throw new HttpError(409, "Order status could not be changed.");
      }
      for (const item of order.items) {
        await tx.storeProduct.update({
          where: { id: item.productId },
          data: { quantity: { increment: item.quantity } },
        });
      }
    } else {
      const allowedFrom: Array<"PENDING" | "CONFIRMED" | "FULFILLED"> =
        body.status === "PENDING"
          ? ["PENDING"]
          : body.status === "CONFIRMED"
            ? ["PENDING", "CONFIRMED"]
            : ["PENDING", "CONFIRMED", "FULFILLED"];
      const moved = await tx.storeOrder.updateMany({
        where: {
          id,
          store: { userId: req.userId!, isDeleted: false },
          status: { in: allowedFrom },
        },
        data: { status: body.status },
      });
      if (moved.count !== 1) {
        throw new HttpError(409, "Order status could not be changed.");
      }
    }
    return tx.storeOrder.findUniqueOrThrow({ where: { id } });
  });
  res.status(200).json({ order: { id: updated.id, status: updated.status, total: updated.total.toString() } });
}));

export default router;
