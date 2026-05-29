"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.webhookEndpoints = exports.invoicesSaas = exports.subscriptions = exports.subscriptionPlans = exports.apiTokens = exports.blocklists = exports.followUps = exports.contacts = exports.affiliatePayouts = exports.affiliateSubmits = exports.affiliateClicks = exports.affiliates = exports.payoutStatusEnum = exports.billing = exports.kycDetails = exports.auditLogs = exports.passwordResetLogs = exports.passwordResets = exports.payoutRequests = exports.donations = exports.campaignUpdates = exports.campaigns = exports.users = exports.tenantSettings = exports.tenants = exports.tenantStatusEnum = exports.userRoleEnum = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
// Enums matching schema.sql
exports.userRoleEnum = (0, pg_core_1.pgEnum)("user_role", [
    "super_admin",
    "tenant_owner",
    "staff",
    "cs",
    "fundraiser",
    "donatur"
]);
exports.tenantStatusEnum = (0, pg_core_1.pgEnum)("tenant_status", [
    "active",
    "suspended",
    "trial",
    "pending",
    "cancelled"
]);
// 1. dna_tenants
exports.tenants = (0, pg_core_1.pgTable)("dna_tenants", {
    id: (0, pg_core_1.uuid)("id").primaryKey().defaultRandom(),
    slug: (0, pg_core_1.text)("slug").notNull().unique(),
    name: (0, pg_core_1.text)("name").notNull(),
    email: (0, pg_core_1.text)("email").notNull().unique(),
    customDomain: (0, pg_core_1.text)("custom_domain").unique(),
    status: (0, exports.tenantStatusEnum)("status").notNull().default("pending"),
    escrowBalance: (0, pg_core_1.numeric)("escrow_balance").notNull().default("0"),
    subscription: (0, pg_core_1.jsonb)("subscription").notNull().default({}),
    branding: (0, pg_core_1.jsonb)("branding").notNull().default({}),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at", { withTimezone: true }).notNull().defaultNow()
});
// 2. dna_tenant_settings
exports.tenantSettings = (0, pg_core_1.pgTable)("dna_tenant_settings", {
    id: (0, pg_core_1.bigserial)("id", { mode: "bigint" }).primaryKey(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    key: (0, pg_core_1.text)("key").notNull(),
    value: (0, pg_core_1.text)("value"),
    valueJson: (0, pg_core_1.jsonb)("value_json"),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at", { withTimezone: true }).notNull().defaultNow()
});
// 3. dna_users
exports.users = (0, pg_core_1.pgTable)("dna_users", {
    id: (0, pg_core_1.uuid)("id").primaryKey().defaultRandom(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").references(() => exports.tenants.id, { onDelete: "cascade" }),
    userRandid: (0, pg_core_1.text)("user_randid").unique(),
    email: (0, pg_core_1.text)("email").notNull(),
    passwordHash: (0, pg_core_1.text)("password_hash"),
    displayName: (0, pg_core_1.text)("display_name"),
    firstName: (0, pg_core_1.text)("first_name"),
    lastName: (0, pg_core_1.text)("last_name"),
    role: (0, exports.userRoleEnum)("role").notNull().default("donatur"),
    userWa: (0, pg_core_1.text)("user_wa"),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at", { withTimezone: true }).notNull().defaultNow()
});
// 4. dna_campaigns
exports.campaigns = (0, pg_core_1.pgTable)("dna_campaigns", {
    id: (0, pg_core_1.bigserial)("id", { mode: "bigint" }).primaryKey(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    campaignId: (0, pg_core_1.text)("campaign_id").notNull(),
    title: (0, pg_core_1.text)("title").notNull(),
    slug: (0, pg_core_1.text)("slug").notNull(),
    target: (0, pg_core_1.numeric)("target"),
    minDonation: (0, pg_core_1.numeric)("minimum_donate").default("10000"), // Phase 3
    maxDonation: (0, pg_core_1.numeric)("maximum_donate"), // Phase 3
    publishStatus: (0, pg_core_1.smallint)("publish_status").notNull().default(0),
    formType: (0, pg_core_1.smallint)("form_type").notNull().default(1),
    formConfig: (0, pg_core_1.jsonb)("form_config").notNull().default({}),
    csRotatorConfig: (0, pg_core_1.jsonb)("cs_rotator_config").notNull().default({}),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at", { withTimezone: true }).notNull().defaultNow()
});
exports.campaignUpdates = (0, pg_core_1.pgTable)("dna_campaign_updates", {
    id: (0, pg_core_1.bigserial)("id", { mode: "bigint" }).primaryKey(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    campaignId: (0, pg_core_1.text)("campaign_id").notNull(),
    title: (0, pg_core_1.text)("title"),
    information: (0, pg_core_1.text)("information"),
    userId: (0, pg_core_1.uuid)("user_id").references(() => exports.users.id),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow()
});
// 5. dna_donations
exports.donations = (0, pg_core_1.pgTable)("dna_donations", {
    id: (0, pg_core_1.bigserial)("id", { mode: "bigint" }).primaryKey(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    campaignId: (0, pg_core_1.text)("campaign_id").notNull(),
    invoiceId: (0, pg_core_1.text)("invoice_id").notNull().unique(),
    userId: (0, pg_core_1.uuid)("user_id").references(() => exports.users.id),
    name: (0, pg_core_1.text)("name").notNull(),
    whatsapp: (0, pg_core_1.text)("whatsapp"),
    email: (0, pg_core_1.text)("email"),
    nominal: (0, pg_core_1.numeric)("nominal").notNull(),
    uniqueCode: (0, pg_core_1.integer)("unique_number").default(0), // Phase 3: 3 digit unique code
    mainDonate: (0, pg_core_1.numeric)("main_donate"),
    paymentGateway: (0, pg_core_1.text)("payment_gateway"), // midtrans, tripay, ipaymu, moota, etc
    paymentMethod: (0, pg_core_1.text)("payment_method"), // qris, va_bca, etc
    settlementType: (0, pg_core_1.text)("settlement_type").notNull().default("direct"), // direct or escrow
    feePlatform: (0, pg_core_1.numeric)("fee_platform").default("0"),
    feeGateway: (0, pg_core_1.numeric)("fee_gateway").default("0"),
    netAmount: (0, pg_core_1.numeric)("net_amount").default("0"),
    // existing columns
    status: (0, pg_core_1.smallint)("status").notNull().default(0),
    csId: (0, pg_core_1.uuid)("cs_id").references(() => exports.users.id),
    affUserId: (0, pg_core_1.uuid)("aff_user_id").references(() => exports.users.id),
    utmData: (0, pg_core_1.jsonb)("utm_data").notNull().default({}),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at", { withTimezone: true }).notNull().defaultNow()
});
exports.payoutRequests = (0, pg_core_1.pgTable)("dna_payout_requests", {
    id: (0, pg_core_1.uuid)("id").primaryKey().defaultRandom(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    amount: (0, pg_core_1.numeric)("amount").notNull(),
    status: (0, pg_core_1.text)("status").notNull().default("pending"), // pending, approved, rejected, completed
    bankName: (0, pg_core_1.text)("bank_name"),
    bankAccount: (0, pg_core_1.text)("bank_account"),
    accountName: (0, pg_core_1.text)("account_name"),
    processedBy: (0, pg_core_1.uuid)("processed_by").references(() => exports.users.id),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at", { withTimezone: true }).notNull().defaultNow()
});
// Phase 1: Additional Tables
exports.passwordResets = (0, pg_core_1.pgTable)("dna_password_resets", {
    id: (0, pg_core_1.bigserial)("id", { mode: "bigint" }).primaryKey(),
    userId: (0, pg_core_1.uuid)("user_id").references(() => exports.users.id, { onDelete: "cascade" }),
    email: (0, pg_core_1.text)("email").notNull(),
    resetCode: (0, pg_core_1.text)("reset_code").notNull().unique(),
    resetStatus: (0, pg_core_1.boolean)("reset_status").notNull().default(false),
    ip: (0, pg_core_1.text)("ip"),
    os: (0, pg_core_1.text)("os"),
    browser: (0, pg_core_1.text)("browser"),
    expiresAt: (0, pg_core_1.timestamp)("expires_at", { withTimezone: true }),
    usedAt: (0, pg_core_1.timestamp)("used_at", { withTimezone: true }),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow()
});
exports.passwordResetLogs = (0, pg_core_1.pgTable)("dna_password_reset_logs", {
    id: (0, pg_core_1.bigserial)("id", { mode: "bigint" }).primaryKey(),
    email: (0, pg_core_1.text)("email").notNull(),
    ip: (0, pg_core_1.text)("ip"),
    os: (0, pg_core_1.text)("os"),
    browser: (0, pg_core_1.text)("browser"),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow()
});
exports.auditLogs = (0, pg_core_1.pgTable)("dna_audit_logs", {
    id: (0, pg_core_1.uuid)("id").primaryKey().defaultRandom(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").references(() => exports.tenants.id),
    userId: (0, pg_core_1.uuid)("user_id").references(() => exports.users.id),
    action: (0, pg_core_1.text)("action").notNull(), // e.g., 'kyc_submitted', 'kyc_approved'
    details: (0, pg_core_1.text)("details"), // JSON string
    ipAddress: (0, pg_core_1.text)("ip_address"),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow()
});
exports.kycDetails = (0, pg_core_1.pgTable)("dna_kyc_details", {
    id: (0, pg_core_1.bigserial)("id", { mode: "bigint" }).primaryKey(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    userId: (0, pg_core_1.uuid)("user_id").notNull().references(() => exports.users.id, { onDelete: "cascade" }),
    uNamaLengkap: (0, pg_core_1.text)("u_nama_lengkap"),
    uEmail: (0, pg_core_1.text)("u_email"),
    uWhatsapp: (0, pg_core_1.text)("u_whatsapp"),
    uJabatan: (0, pg_core_1.text)("u_jabatan"),
    uNamaKetua: (0, pg_core_1.text)("u_nama_ketua"),
    uAlamatLengkap: (0, pg_core_1.text)("u_alamat_lengkap"),
    uProgramUnggulan: (0, pg_core_1.text)("u_program_unggulan"),
    uProfile: (0, pg_core_1.text)("u_profile"),
    uKtp: (0, pg_core_1.text)("u_ktp"),
    uKtpSelfie: (0, pg_core_1.text)("u_ktp_selfie"),
    uLegalitas: (0, pg_core_1.text)("u_legalitas"),
    reviewStatus: (0, pg_core_1.text)("review_status").notNull().default("pending"),
    reviewNote: (0, pg_core_1.text)("review_note"),
    reviewedBy: (0, pg_core_1.uuid)("reviewed_by").references(() => exports.users.id),
    reviewedAt: (0, pg_core_1.timestamp)("reviewed_at", { withTimezone: true }),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at", { withTimezone: true }).notNull().defaultNow()
});
exports.billing = (0, pg_core_1.pgTable)("dna_billing", {
    id: (0, pg_core_1.uuid)("id").primaryKey().defaultRandom(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    planId: (0, pg_core_1.text)("plan_id"),
    status: (0, pg_core_1.text)("status").notNull().default("active"),
    nextBillingDate: (0, pg_core_1.timestamp)("next_billing_date", { withTimezone: true }),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at", { withTimezone: true }).notNull().defaultNow()
});
exports.payoutStatusEnum = (0, pg_core_1.pgEnum)("payout_status", ["pending", "approved", "rejected"]);
exports.affiliates = (0, pg_core_1.pgTable)("dna_affiliates", {
    id: (0, pg_core_1.bigserial)("id", { mode: "bigint" }).primaryKey(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    campaignId: (0, pg_core_1.text)("campaign_id").notNull(),
    userId: (0, pg_core_1.uuid)("user_id").notNull().references(() => exports.users.id, { onDelete: "cascade" }),
    affCode: (0, pg_core_1.text)("aff_code").notNull().unique(),
    commissionRules: (0, pg_core_1.jsonb)("commission_rules").notNull().default({}),
    isActive: (0, pg_core_1.boolean)("is_active").notNull().default(true),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow()
});
exports.affiliateClicks = (0, pg_core_1.pgTable)("dna_affiliate_clicks", {
    id: (0, pg_core_1.bigserial)("id", { mode: "bigint" }).primaryKey(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    campaignId: (0, pg_core_1.text)("campaign_id"),
    affcodeId: (0, pg_core_1.bigint)("affcode_id", { mode: "bigint" }).references(() => exports.affiliates.id),
    ip: (0, pg_core_1.text)("ip"),
    os: (0, pg_core_1.text)("os"),
    browser: (0, pg_core_1.text)("browser"),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow()
});
exports.affiliateSubmits = (0, pg_core_1.pgTable)("dna_affiliate_submits", {
    id: (0, pg_core_1.bigserial)("id", { mode: "bigint" }).primaryKey(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    donationId: (0, pg_core_1.bigint)("donation_id", { mode: "bigint" }).references(() => exports.donations.id),
    campaignId: (0, pg_core_1.text)("campaign_id"),
    affcodeId: (0, pg_core_1.bigint)("affcode_id", { mode: "bigint" }).references(() => exports.affiliates.id),
    payoutStatus: (0, exports.payoutStatusEnum)("payout_status").notNull().default("pending"),
    nominalCommission: (0, pg_core_1.numeric)("nominal_commission").notNull().default("0"),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at", { withTimezone: true }).notNull().defaultNow()
});
exports.affiliatePayouts = (0, pg_core_1.pgTable)("dna_affiliate_payouts", {
    id: (0, pg_core_1.bigserial)("id", { mode: "bigint" }).primaryKey(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    userId: (0, pg_core_1.uuid)("user_id").notNull().references(() => exports.users.id),
    payoutNumber: (0, pg_core_1.text)("payout_number").notNull().unique(),
    affSubmitIds: (0, pg_core_1.jsonb)("aff_submit_ids").notNull().default([]),
    nominalPayout: (0, pg_core_1.numeric)("nominal_payout").notNull(),
    status: (0, exports.payoutStatusEnum)("status").notNull().default("pending"),
    image: (0, pg_core_1.text)("image"),
    bankName: (0, pg_core_1.text)("bank_name"),
    bankNo: (0, pg_core_1.text)("bank_no"),
    bankAn: (0, pg_core_1.text)("bank_an"),
    adminNote: (0, pg_core_1.text)("admin_note"),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at", { withTimezone: true }).notNull().defaultNow()
});
exports.contacts = (0, pg_core_1.pgTable)("dna_contacts", {
    id: (0, pg_core_1.uuid)("id").primaryKey().defaultRandom(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    name: (0, pg_core_1.text)("name").notNull(),
    email: (0, pg_core_1.text)("email"),
    phone: (0, pg_core_1.text)("phone"),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at", { withTimezone: true }).notNull().defaultNow()
});
exports.followUps = (0, pg_core_1.pgTable)("dna_follow_ups", {
    id: (0, pg_core_1.uuid)("id").primaryKey().defaultRandom(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    contactId: (0, pg_core_1.uuid)("contact_id").references(() => exports.contacts.id),
    donationId: (0, pg_core_1.bigint)("donation_id", { mode: "bigint" }).references(() => exports.donations.id),
    status: (0, pg_core_1.text)("status").notNull().default("pending"),
    notes: (0, pg_core_1.text)("notes"),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at", { withTimezone: true }).notNull().defaultNow()
});
exports.blocklists = (0, pg_core_1.pgTable)("dna_blocklists", {
    id: (0, pg_core_1.bigserial)("id", { mode: "bigint" }).primaryKey(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    type: (0, pg_core_1.text)("type").notNull(), // 'ip' or 'whatsapp'
    value: (0, pg_core_1.text)("value").notNull(),
    note: (0, pg_core_1.text)("note"),
    status: (0, pg_core_1.text)("status").notNull().default("blocked"),
    createdBy: (0, pg_core_1.uuid)("created_by").references(() => exports.users.id),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow()
});
exports.apiTokens = (0, pg_core_1.pgTable)("dna_api_tokens", {
    id: (0, pg_core_1.uuid)("id").primaryKey().defaultRandom(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    userId: (0, pg_core_1.uuid)("user_id").references(() => exports.users.id, { onDelete: "set null" }),
    name: (0, pg_core_1.text)("name").notNull(),
    tokenHash: (0, pg_core_1.text)("token_hash").notNull().unique(),
    permissions: (0, pg_core_1.jsonb)("permissions").notNull().default({}),
    lastUsedAt: (0, pg_core_1.timestamp)("last_used_at", { withTimezone: true }),
    expiresAt: (0, pg_core_1.timestamp)("expires_at", { withTimezone: true }),
    isActive: (0, pg_core_1.boolean)("is_active").notNull().default(true),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow()
});
exports.subscriptionPlans = (0, pg_core_1.pgTable)("dna_subscription_plans", {
    id: (0, pg_core_1.serial)("id").primaryKey(),
    slug: (0, pg_core_1.text)("slug").notNull().unique(), // 'basic', 'pro', 'enterprise'
    name: (0, pg_core_1.text)("name").notNull(),
    description: (0, pg_core_1.text)("description"),
    priceMonthly: (0, pg_core_1.numeric)("price_monthly").notNull().default("0"),
    priceYearly: (0, pg_core_1.numeric)("price_yearly").notNull().default("0"),
    currency: (0, pg_core_1.text)("currency").notNull().default("IDR"),
    limits: (0, pg_core_1.jsonb)("limits").notNull().default({}),
    features: (0, pg_core_1.jsonb)("features").notNull().default({}),
    isActive: (0, pg_core_1.boolean)("is_active").notNull().default(true),
    sortOrder: (0, pg_core_1.smallint)("sort_order").notNull().default(0),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at", { withTimezone: true }).notNull().defaultNow()
});
exports.subscriptions = (0, pg_core_1.pgTable)("dna_subscriptions", {
    id: (0, pg_core_1.uuid)("id").primaryKey().defaultRandom(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    plan: (0, pg_core_1.text)("plan").notNull().default("basic"),
    status: (0, pg_core_1.text)("status").notNull().default("trial"),
    billingCycle: (0, pg_core_1.text)("billing_cycle").notNull().default("monthly"),
    price: (0, pg_core_1.numeric)("price").notNull().default("0"),
    currency: (0, pg_core_1.text)("currency").notNull().default("IDR"),
    trialEndsAt: (0, pg_core_1.timestamp)("trial_ends_at", { withTimezone: true }),
    currentPeriodStart: (0, pg_core_1.timestamp)("current_period_start", { withTimezone: true }),
    currentPeriodEnd: (0, pg_core_1.timestamp)("current_period_end", { withTimezone: true }),
    cancelledAt: (0, pg_core_1.timestamp)("cancelled_at", { withTimezone: true }),
    gateway: (0, pg_core_1.text)("gateway"),
    gatewaySubscriptionId: (0, pg_core_1.text)("gateway_subscription_id"),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at", { withTimezone: true }).notNull().defaultNow()
});
exports.invoicesSaas = (0, pg_core_1.pgTable)("dna_invoices_saas", {
    id: (0, pg_core_1.uuid)("id").primaryKey().defaultRandom(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    subscriptionId: (0, pg_core_1.uuid)("subscription_id").references(() => exports.subscriptions.id),
    invoiceNumber: (0, pg_core_1.text)("invoice_number").notNull().unique(),
    amount: (0, pg_core_1.numeric)("amount").notNull(),
    currency: (0, pg_core_1.text)("currency").notNull().default("IDR"),
    status: (0, pg_core_1.text)("status").notNull().default("unpaid"),
    dueDate: (0, pg_core_1.timestamp)("due_date", { withTimezone: true }),
    paidAt: (0, pg_core_1.timestamp)("paid_at", { withTimezone: true }),
    paymentMethod: (0, pg_core_1.text)("payment_method"),
    paymentProof: (0, pg_core_1.text)("payment_proof"),
    notes: (0, pg_core_1.text)("notes"),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at", { withTimezone: true }).notNull().defaultNow()
});
exports.webhookEndpoints = (0, pg_core_1.pgTable)("dna_webhook_endpoints", {
    id: (0, pg_core_1.uuid)("id").primaryKey().defaultRandom(),
    tenantId: (0, pg_core_1.uuid)("tenant_id").notNull().references(() => exports.tenants.id, { onDelete: "cascade" }),
    name: (0, pg_core_1.text)("name"),
    url: (0, pg_core_1.text)("url").notNull(),
    events: (0, pg_core_1.jsonb)("events").notNull().default([]),
    secretKey: (0, pg_core_1.text)("secret_key"),
    isActive: (0, pg_core_1.boolean)("is_active").notNull().default(true),
    lastUsedAt: (0, pg_core_1.timestamp)("last_used_at", { withTimezone: true }),
    createdAt: (0, pg_core_1.timestamp)("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at", { withTimezone: true }).notNull().defaultNow()
});
