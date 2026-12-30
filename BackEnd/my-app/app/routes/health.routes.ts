import { Router } from "express";
import prisma from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/http.js";

const router = Router();

router.get("/health/live", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

router.get(
  "/health/ready",
  asyncHandler(async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.status(200).json({ status: "ok" });
    } catch {
      res.status(503).json({ status: "unavailable" });
    }
  }),
);

export default router;