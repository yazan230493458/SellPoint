import assert from "node:assert/strict";
import test from "node:test";
import {
  PROJECT_TRANSITIONS,
  SERVICE_ORDER_TRANSITIONS,
  splitSarAmount,
} from "../lib/freelance-policy.js";
import {
  assertSafeIntegrationDatabase,
  createIntegrationPrisma,
  integrationTestsEnabled,
} from "../lib/test-database.js";

test("freelance policy helpers", () => {
  const split = splitSarAmount("100.00");
  assert.equal(split.amount, "100.00");
  assert.equal(split.commission, "10.00");
  assert.equal(split.sellerAmount, "90.00");
  assert.equal(SERVICE_ORDER_TRANSITIONS.PENDING_PAYMENT?.includes("PAID"), true);
  assert.equal(SERVICE_ORDER_TRANSITIONS.PENDING_PAYMENT?.includes("COMPLETED"), false);
  assert.equal(PROJECT_TRANSITIONS.RECEIVING_PROPOSALS?.includes("IN_PROGRESS"), true);
});

test(
  "freelance workflow database integration",
  { skip: !integrationTestsEnabled() },
  async () => {
    const testUrl = process.env.DATABASE_URL_TEST!.trim();
    assertSafeIntegrationDatabase(testUrl);

    const prisma = createIntegrationPrisma();
    const stamp = Date.now();

    try {
      const category = await prisma.freelanceCategory.findFirst({ where: { parentId: { not: null } } });
      assert.ok(category);

      const seller = await prisma.users.create({
        data: {
          email: `freelance-seller-${stamp}@example.test`,
          username: `flseller${stamp}`.slice(0, 20),
          firstName: "Free",
          lastName: "Seller",
          passwordHash: "x",
        },
      });
      const buyer = await prisma.users.create({
        data: {
          email: `freelance-buyer-${stamp}@example.test`,
          username: `flbuyer${stamp}`.slice(0, 20),
          firstName: "Free",
          lastName: "Buyer",
          passwordHash: "x",
        },
      });

      const service = await prisma.freelanceService.create({
        data: {
          userId: seller.id,
          categoryId: category.id,
          title: "Workflow logo design",
          description: "A complete logo package used only for workflow verification.",
          price: "100.00",
          deliveryDays: 3,
          status: "ACTIVE",
          packages: {
            create: { name: "Basic", price: "100.00", deliveryDays: 3, revisions: 1, isBase: true },
          },
        },
      });

      const order = await prisma.serviceOrder.create({
        data: {
          serviceId: service.id,
          buyerId: buyer.id,
          sellerId: seller.id,
          title: service.title,
          amount: "100.00",
          commission: "10.00",
          sellerEarnings: "90.00",
          deliveryDays: 3,
          revisionsAllowed: 1,
          requirements: "Need a simple wordmark for verification.",
          status: "PENDING_PAYMENT",
        },
      });

      const unpaidStart = await prisma.serviceOrder.updateMany({
        where: { id: order.id, status: "PAID" },
        data: { status: "IN_PROGRESS" },
      });
      assert.equal(unpaidStart.count, 0);

      await prisma.serviceOrder.update({ where: { id: order.id }, data: { status: "PAID" } });
      const started = await prisma.serviceOrder.updateMany({
        where: { id: order.id, status: "PAID" },
        data: { status: "IN_PROGRESS" },
      });
      assert.equal(started.count, 1);

      const project = await prisma.freelanceProject.create({
        data: {
          clientId: buyer.id,
          categoryId: category.id,
          title: "Workflow marketing site",
          description: "Build a small marketing site for workflow verification.",
          budgetMin: "200.00",
          budgetMax: "400.00",
          durationDays: 10,
          status: "RECEIVING_PROPOSALS",
        },
      });
      const proposal = await prisma.projectProposal.create({
        data: {
          projectId: project.id,
          freelancerId: seller.id,
          coverLetter: "I can deliver this marketing site within the requested budget.",
          amount: "300.00",
          deliveryDays: 8,
        },
      });
      const awarded = await prisma.freelanceProject.updateMany({
        where: { id: project.id, awardedProposalId: null, status: "RECEIVING_PROPOSALS" },
        data: { status: "IN_PROGRESS", awardedProposalId: proposal.id, freelancerId: seller.id },
      });
      assert.equal(awarded.count, 1);

      await prisma.freelanceReview.deleteMany({ where: { serviceOrderId: order.id } });
      await prisma.projectProposal.deleteMany({ where: { projectId: project.id } });
      await prisma.freelanceProject.delete({ where: { id: project.id } });
      await prisma.serviceOrder.delete({ where: { id: order.id } });
      await prisma.freelanceService.delete({ where: { id: service.id } });
      await prisma.users.deleteMany({ where: { id: { in: [seller.id, buyer.id] } } });
    } finally {
      await prisma.$disconnect();
    }
  },
);