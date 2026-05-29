import { pgTable, text, timestamp, uuid, pgEnum, integer, smallint, numeric, bigserial, bigint, jsonb, boolean, serial } from "drizzle-orm/pg-core";

// Enums matching schema.sql
export const userRoleEnum = pgEnum("user_role", [
  "super_admin",
  "tenant_owner",
  "staff",
  "cs",
  "fundraiser",
  "donatur"
]);

export const tenantStatusEnum = pgEnum("tenant_status", [
  "active",
  "suspended",
  "trial",
  "pending",
  "cancelled"
]);

// 1. dna_tenants
export const tenants = pgTable("dna_tenants", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  customDomain: text("custom_domain").unique(),
  status: tenantStatusEnum("status").notNull().default("pending"),
  escrowBalance: numeric("escrow_balance").notNull().default("0"),
  subscription: jsonb("subscription").notNull().default({}),
  branding: jsonb("branding").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

// 2. dna_tenant_settings
export const tenantSettings = pgTable("dna_tenant_settings", {
  id: bigserial("id", { mode: "bigint" }).primaryKey(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  value: text("value"),
  valueJson: jsonb("value_json"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

// 3. dna_users
export const users = pgTable("dna_users", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "cascade" }),
  userRandid: text("user_randid").unique(),
  email: text("email").notNull(),
  passwordHash: text("password_hash"),
  displayName: text("display_name"),
  firstName: text("first_name"),
  lastName: text("last_name"),
  role: userRoleEnum("role").notNull().default("donatur"),
  userWa: text("user_wa"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

// 4. dna_campaigns
export const campaigns = pgTable("dna_campaigns", {
  id: bigserial("id", { mode: "bigint" }).primaryKey(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  campaignId: text("campaign_id").notNull(),
  title: text("title").notNull(),
  slug: text("slug").notNull(),
  target: numeric("target"),
  minDonation: numeric("minimum_donate").default("10000"), // Phase 3
  maxDonation: numeric("maximum_donate"), // Phase 3
  publishStatus: smallint("publish_status").notNull().default(0),
  formType: smallint("form_type").notNull().default(1),
  formConfig: jsonb("form_config").notNull().default({}),
  csRotatorConfig: jsonb("cs_rotator_config").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const campaignUpdates = pgTable("dna_campaign_updates", {
  id: bigserial("id", { mode: "bigint" }).primaryKey(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  campaignId: text("campaign_id").notNull(),
  title: text("title"),
  information: text("information"),
  userId: uuid("user_id").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

// 5. dna_donations
export const donations = pgTable("dna_donations", {
  id: bigserial("id", { mode: "bigint" }).primaryKey(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  campaignId: text("campaign_id").notNull(),
  invoiceId: text("invoice_id").notNull().unique(),
  userId: uuid("user_id").references(() => users.id),
  name: text("name").notNull(),
  whatsapp: text("whatsapp"),
  email: text("email"),
  nominal: numeric("nominal").notNull(),
  uniqueCode: integer("unique_number").default(0), // Phase 3: 3 digit unique code
  mainDonate: numeric("main_donate"),
  paymentGateway: text("payment_gateway"), // midtrans, tripay, ipaymu, moota, etc
  paymentMethod: text("payment_method"), // qris, va_bca, etc
  settlementType: text("settlement_type").notNull().default("direct"), // direct or escrow
  feePlatform: numeric("fee_platform").default("0"),
  feeGateway: numeric("fee_gateway").default("0"),
  netAmount: numeric("net_amount").default("0"),
  // existing columns
  status: smallint("status").notNull().default(0),
  csId: uuid("cs_id").references(() => users.id),
  affUserId: uuid("aff_user_id").references(() => users.id),
  utmData: jsonb("utm_data").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const payoutRequests = pgTable("dna_payout_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  amount: numeric("amount").notNull(),
  status: text("status").notNull().default("pending"), // pending, approved, rejected, completed
  bankName: text("bank_name"),
  bankAccount: text("bank_account"),
  accountName: text("account_name"),
  processedBy: uuid("processed_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

// Phase 1: Additional Tables
export const passwordResets = pgTable("dna_password_resets", {
  id: bigserial("id", { mode: "bigint" }).primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  resetCode: text("reset_code").notNull().unique(),
  resetStatus: boolean("reset_status").notNull().default(false),
  ip: text("ip"),
  os: text("os"),
  browser: text("browser"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const passwordResetLogs = pgTable("dna_password_reset_logs", {
  id: bigserial("id", { mode: "bigint" }).primaryKey(),
  email: text("email").notNull(),
  ip: text("ip"),
  os: text("os"),
  browser: text("browser"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const auditLogs = pgTable("dna_audit_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").references(() => tenants.id),
  userId: uuid("user_id").references(() => users.id),
  action: text("action").notNull(), // e.g., 'kyc_submitted', 'kyc_approved'
  details: text("details"), // JSON string
  ipAddress: text("ip_address"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const kycDetails = pgTable("dna_kyc_details", {
  id: bigserial("id", { mode: "bigint" }).primaryKey(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  uNamaLengkap: text("u_nama_lengkap"),
  uEmail: text("u_email"),
  uWhatsapp: text("u_whatsapp"),
  uJabatan: text("u_jabatan"),
  uNamaKetua: text("u_nama_ketua"),
  uAlamatLengkap: text("u_alamat_lengkap"),
  uProgramUnggulan: text("u_program_unggulan"),
  uProfile: text("u_profile"),
  uKtp: text("u_ktp"),
  uKtpSelfie: text("u_ktp_selfie"),
  uLegalitas: text("u_legalitas"),
  reviewStatus: text("review_status").notNull().default("pending"),
  reviewNote: text("review_note"),
  reviewedBy: uuid("reviewed_by").references(() => users.id),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const billing = pgTable("dna_billing", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  planId: text("plan_id"),
  status: text("status").notNull().default("active"),
  nextBillingDate: timestamp("next_billing_date", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const payoutStatusEnum = pgEnum("payout_status", ["pending", "approved", "rejected"]);

export const affiliates = pgTable("dna_affiliates", {
  id: bigserial("id", { mode: "bigint" }).primaryKey(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  campaignId: text("campaign_id").notNull(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  affCode: text("aff_code").notNull().unique(),
  commissionRules: jsonb("commission_rules").notNull().default({}),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const affiliateClicks = pgTable("dna_affiliate_clicks", {
  id: bigserial("id", { mode: "bigint" }).primaryKey(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  campaignId: text("campaign_id"),
  affcodeId: bigint("affcode_id", { mode: "bigint" }).references(() => affiliates.id),
  ip: text("ip"),
  os: text("os"),
  browser: text("browser"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const affiliateSubmits = pgTable("dna_affiliate_submits", {
  id: bigserial("id", { mode: "bigint" }).primaryKey(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  donationId: bigint("donation_id", { mode: "bigint" }).references(() => donations.id),
  campaignId: text("campaign_id"),
  affcodeId: bigint("affcode_id", { mode: "bigint" }).references(() => affiliates.id),
  payoutStatus: payoutStatusEnum("payout_status").notNull().default("pending"),
  nominalCommission: numeric("nominal_commission").notNull().default("0"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const affiliatePayouts = pgTable("dna_affiliate_payouts", {
  id: bigserial("id", { mode: "bigint" }).primaryKey(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id),
  payoutNumber: text("payout_number").notNull().unique(),
  affSubmitIds: jsonb("aff_submit_ids").notNull().default([]),
  nominalPayout: numeric("nominal_payout").notNull(),
  status: payoutStatusEnum("status").notNull().default("pending"),
  image: text("image"),
  bankName: text("bank_name"),
  bankNo: text("bank_no"),
  bankAn: text("bank_an"),
  adminNote: text("admin_note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const contacts = pgTable("dna_contacts", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const followUps = pgTable("dna_follow_ups", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  contactId: uuid("contact_id").references(() => contacts.id),
  donationId: bigint("donation_id", { mode: "bigint" }).references(() => donations.id),
  status: text("status").notNull().default("pending"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const blocklists = pgTable("dna_blocklists", {
  id: bigserial("id", { mode: "bigint" }).primaryKey(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  type: text("type").notNull(), // 'ip' or 'whatsapp'
  value: text("value").notNull(),
  note: text("note"),
  status: text("status").notNull().default("blocked"),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const apiTokens = pgTable("dna_api_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  permissions: jsonb("permissions").notNull().default({}),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const subscriptionPlans = pgTable("dna_subscription_plans", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(), // 'basic', 'pro', 'enterprise'
  name: text("name").notNull(),
  description: text("description"),
  priceMonthly: numeric("price_monthly").notNull().default("0"),
  priceYearly: numeric("price_yearly").notNull().default("0"),
  currency: text("currency").notNull().default("IDR"),
  limits: jsonb("limits").notNull().default({}),
  features: jsonb("features").notNull().default({}),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: smallint("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const subscriptions = pgTable("dna_subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  plan: text("plan").notNull().default("basic"),
  status: text("status").notNull().default("trial"),
  billingCycle: text("billing_cycle").notNull().default("monthly"),
  price: numeric("price").notNull().default("0"),
  currency: text("currency").notNull().default("IDR"),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  currentPeriodStart: timestamp("current_period_start", { withTimezone: true }),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  gateway: text("gateway"),
  gatewaySubscriptionId: text("gateway_subscription_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const invoicesSaas = pgTable("dna_invoices_saas", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  subscriptionId: uuid("subscription_id").references(() => subscriptions.id),
  invoiceNumber: text("invoice_number").notNull().unique(),
  amount: numeric("amount").notNull(),
  currency: text("currency").notNull().default("IDR"),
  status: text("status").notNull().default("unpaid"),
  dueDate: timestamp("due_date", { withTimezone: true }),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  paymentMethod: text("payment_method"),
  paymentProof: text("payment_proof"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const webhookEndpoints = pgTable("dna_webhook_endpoints", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  name: text("name"),
  url: text("url").notNull(),
  events: jsonb("events").notNull().default([]),
  secretKey: text("secret_key"),
  isActive: boolean("is_active").notNull().default(true),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});
