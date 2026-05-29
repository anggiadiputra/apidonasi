import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import * as dotenv from "dotenv";
import { tenantMiddleware } from "./middleware/tenant.js";
import { notificationWorker } from "./utils/queue.js";
import { authRoutes } from "./routes/auth.routes.js";
import { kycRoutes } from "./routes/kyc.routes.js";
import { campaignRoutes } from "./routes/campaign.routes.js";
import { donationRoutes } from "./routes/donation.routes.js";
import { zakatRoutes } from "./routes/zakat.routes.js";
import { paymentRoutes } from "./routes/payment.routes.js";
import { checkoutRoutes } from "./routes/checkout.routes.js";
import { payoutRoutes } from "./routes/payout.routes.js";
import { affiliateRoutes } from "./routes/affiliate.routes.js";
import { securityRoutes } from "./routes/security.routes.js";
import { analyticsRoutes } from "./routes/analytics.routes.js";
import { tenantRoutes } from "./routes/tenant.routes.js";

import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";

dotenv.config();

export const app = Fastify({
  logger: true,
});

// ----------------------------------------------------------------
// Core Plugins
// ----------------------------------------------------------------
app.register(cors, {
  origin: "*",
});

app.addContentTypeParser("text/csv", { parseAs: "string" }, (req, body, done) => {
  done(null, body);
});

// ----------------------------------------------------------------
// Swagger / OpenAPI Documentation
// ----------------------------------------------------------------
app.register(swagger, {
  openapi: {
    info: {
      title: "SaaS API Documentation",
      description:
        "Complete API reference for the Multi-Tenant SaaS donation platform.\n\n" +
        "**How to authenticate:**\n" +
        "- Public endpoints: No authentication required\n" +
        "- Tenant endpoints: Include `X-Tenant-Slug` header with your tenant slug\n" +
        "- Protected endpoints: Include `Authorization: Bearer <JWT>` or `x-api-key: dja_pat_xxx`\n\n" +
        "**JWT Token:** Obtain from `POST /api/v1/auth/login`\n\n" +
        "**Developer API Key:** Generate from `POST /api/v1/security/tokens` (tenant owner only)",
      version: "1.0.0",
    },
    tags: [
      { name: "Tenant Management", description: "Tenant registration, branding, and profile configuration" },
      { name: "Authentication", description: "User login, registration, token refresh and profile management" },
      { name: "Campaigns", description: "Create and manage fundraising campaigns" },
      { name: "Donations & Checkout", description: "Donation checkout, tracking, status management and statistics" },
      { name: "Payments & Webhooks", description: "Payment gateway configuration and incoming webhooks (Midtrans, Moota)" },
      { name: "Payouts & Disbursements", description: "Tenant payout requests and super-admin approval workflow" },
      { name: "KYC & Verification", description: "Identity verification submissions and admin review" },
      { name: "Affiliate Program", description: "Affiliate registration, click tracking, commissions and payouts" },
      { name: "Zakat Calculator", description: "Islamic zakat calculators for income, wealth, fitrah and agriculture" },
      { name: "Analytics & Reporting", description: "UTM analytics, CSV export/import and printable receipts" },
      { name: "Security & Anti-Spam", description: "IP/WhatsApp blocklist management and developer API token management" },
    ],
    security: [{ basicAuth: [] }],
    components: {
      securitySchemes: {
        basicAuth: {
          type: "http",
          scheme: "basic",
          description: "Use your email as Username and JWT token or API key as Password.",
        },
      },
    },
  },
});

app.register(swaggerUi, {
  routePrefix: "/docs",
  uiConfig: {
    docExpansion: "list",
    filter: true,
    displayRequestDuration: true,
    persistAuthorization: true,
  },
});


app.register(jwt, {
  secret: process.env.JWT_SECRET || "super_secret_jwt_key_saasdonasi_saas_2026",
});

// ----------------------------------------------------------------
// Global Tenant Isolation Middleware
// Runs before all route handlers to populate request.tenant
// ----------------------------------------------------------------
app.addHook("preValidation", async (request, reply) => {
  const path = request.routeOptions.url || "";
  // Exclude global non-tenant routes and webhooks
  if (
    path === "/" ||
    path === "/health" ||
    path === "/api/v1/tenants/register" ||
    path.includes("/webhook")
  ) {
    return;
  }
  await tenantMiddleware(request, reply);
});

// ----------------------------------------------------------------
// Route Registration
// All routes are registered as proper Fastify plugins so Swagger
// can detect and document them correctly.
// ----------------------------------------------------------------
app.register(tenantRoutes);                                            // /, /health, /api/v1/tenants/*, /api/v1/tenant/*
app.register(authRoutes,      { prefix: "/api/v1/auth" });
app.register(kycRoutes,       { prefix: "/api/v1/kyc" });
app.register(campaignRoutes,  { prefix: "/api/v1/campaigns" });
app.register(donationRoutes,  { prefix: "/api/v1/donations" });
app.register(zakatRoutes,     { prefix: "/api/v1/zakat" });
app.register(paymentRoutes,   { prefix: "/api/v1/payments" });
app.register(checkoutRoutes,  { prefix: "/api/v1/checkout" });
app.register(payoutRoutes,    { prefix: "/api/v1/payouts" });
app.register(affiliateRoutes, { prefix: "/api/v1/affiliates" });
app.register(securityRoutes,  { prefix: "/api/v1/security" });
app.register(analyticsRoutes, { prefix: "/api/v1/analytics" });

export { notificationWorker };
