"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.notificationWorker = exports.app = void 0;
const fastify_1 = __importDefault(require("fastify"));
const cors_1 = __importDefault(require("@fastify/cors"));
const jwt_1 = __importDefault(require("@fastify/jwt"));
const dotenv = __importStar(require("dotenv"));
const tenant_js_1 = require("./middleware/tenant.js");
const queue_js_1 = require("./utils/queue.js");
Object.defineProperty(exports, "notificationWorker", { enumerable: true, get: function () { return queue_js_1.notificationWorker; } });
const auth_routes_js_1 = require("./routes/auth.routes.js");
const kyc_routes_js_1 = require("./routes/kyc.routes.js");
const campaign_routes_js_1 = require("./routes/campaign.routes.js");
const donation_routes_js_1 = require("./routes/donation.routes.js");
const zakat_routes_js_1 = require("./routes/zakat.routes.js");
const payment_routes_js_1 = require("./routes/payment.routes.js");
const checkout_routes_js_1 = require("./routes/checkout.routes.js");
const payout_routes_js_1 = require("./routes/payout.routes.js");
const affiliate_routes_js_1 = require("./routes/affiliate.routes.js");
const security_routes_js_1 = require("./routes/security.routes.js");
const analytics_routes_js_1 = require("./routes/analytics.routes.js");
const tenant_routes_js_1 = require("./routes/tenant.routes.js");
const swagger_1 = __importDefault(require("@fastify/swagger"));
const swagger_ui_1 = __importDefault(require("@fastify/swagger-ui"));
dotenv.config();
exports.app = (0, fastify_1.default)({
    logger: true,
});
// ----------------------------------------------------------------
// Core Plugins
// ----------------------------------------------------------------
exports.app.register(cors_1.default, {
    origin: "*",
});
exports.app.addContentTypeParser("text/csv", { parseAs: "string" }, (req, body, done) => {
    done(null, body);
});
// ----------------------------------------------------------------
// Swagger / OpenAPI Documentation
// ----------------------------------------------------------------
exports.app.register(swagger_1.default, {
    openapi: {
        info: {
            title: "SaaS API Documentation",
            description: "Complete API reference for the Multi-Tenant SaaS donation platform.\n\n" +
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
exports.app.register(swagger_ui_1.default, {
    routePrefix: "/docs",
    uiConfig: {
        docExpansion: "list",
        filter: true,
        displayRequestDuration: true,
        persistAuthorization: true,
    },
});
exports.app.register(jwt_1.default, {
    secret: process.env.JWT_SECRET || "super_secret_jwt_key_saasdonasi_saas_2026",
});
// ----------------------------------------------------------------
// Global Tenant Isolation Middleware
// Runs before all route handlers to populate request.tenant
// ----------------------------------------------------------------
exports.app.addHook("preValidation", async (request, reply) => {
    const path = request.routeOptions.url || "";
    // Exclude global non-tenant routes and webhooks
    if (path === "/" ||
        path === "/health" ||
        path === "/api/v1/tenants/register" ||
        path.includes("/webhook")) {
        return;
    }
    await (0, tenant_js_1.tenantMiddleware)(request, reply);
});
// ----------------------------------------------------------------
// Route Registration
// All routes are registered as proper Fastify plugins so Swagger
// can detect and document them correctly.
// ----------------------------------------------------------------
exports.app.register(tenant_routes_js_1.tenantRoutes); // /, /health, /api/v1/tenants/*, /api/v1/tenant/*
exports.app.register(auth_routes_js_1.authRoutes, { prefix: "/api/v1/auth" });
exports.app.register(kyc_routes_js_1.kycRoutes, { prefix: "/api/v1/kyc" });
exports.app.register(campaign_routes_js_1.campaignRoutes, { prefix: "/api/v1/campaigns" });
exports.app.register(donation_routes_js_1.donationRoutes, { prefix: "/api/v1/donations" });
exports.app.register(zakat_routes_js_1.zakatRoutes, { prefix: "/api/v1/zakat" });
exports.app.register(payment_routes_js_1.paymentRoutes, { prefix: "/api/v1/payments" });
exports.app.register(checkout_routes_js_1.checkoutRoutes, { prefix: "/api/v1/checkout" });
exports.app.register(payout_routes_js_1.payoutRoutes, { prefix: "/api/v1/payouts" });
exports.app.register(affiliate_routes_js_1.affiliateRoutes, { prefix: "/api/v1/affiliates" });
exports.app.register(security_routes_js_1.securityRoutes, { prefix: "/api/v1/security" });
exports.app.register(analytics_routes_js_1.analyticsRoutes, { prefix: "/api/v1/analytics" });
