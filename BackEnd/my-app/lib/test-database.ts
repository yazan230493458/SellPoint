import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generator/prisma/client.js";

export const integrationTestsEnabled = () =>
  process.env.SELLPOINT_RUN_INTEGRATION_TESTS === "1" &&
  Boolean(process.env.DATABASE_URL_TEST?.trim());

export const createIntegrationPrisma = () => {
  const url = process.env.DATABASE_URL_TEST?.trim();
  if (!url) {
    throw new Error("DATABASE_URL_TEST is required for integration tests");
  }
  const adapter = new PrismaPg({ connectionString: url });
  return new PrismaClient({ adapter });
};

export const assertSafeIntegrationDatabase = (url: string) => {
  const lower = url.toLowerCase();
  if (lower.includes("neon.tech") && !lower.includes("test") && !lower.includes("staging")) {
    throw new Error("Refusing integration tests against a production-like Neon URL");
  }
};