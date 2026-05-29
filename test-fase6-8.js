const API_URL = "http://localhost:5001";

// Helper for generating unique strings
const randStr = () => Math.random().toString(36).substring(2, 8);

async function runTest() {
  const testId = randStr();
  const tenantSlug = `tenant-saas-${testId}`;
  const ownerEmail = `owner-${testId}@saas.org`;
  const campaignSlug = (num) => `campaign-${num}-${testId}`;
  const testWaNum = `628${Math.floor(100000000 + Math.random() * 900000000)}`;

  console.log(`Starting Fase 6-8 System Verification (ID: ${testId}, WA: ${testWaNum})\n`);

  // ==========================================
  // [1] PREPARATION (Tenant & Owner setup)
  // ==========================================
  console.log("[1] Registering tenant...");
  const regTenantRes = await fetch(`${API_URL}/api/v1/tenants/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      slug: tenantSlug,
      name: `Yayasan SaaS ${testId}`,
      email: `admin-${testId}@saas.org`
    })
  });
  const regTenantData = await regTenantRes.json();
  if (!regTenantData.success) throw new Error("Failed to register tenant");
  const tenantId = regTenantData.data.id;

  console.log("[2] Registering tenant owner...");
  const regOwnerRes = await fetch(`${API_URL}/api/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-tenant-slug": tenantSlug },
    body: JSON.stringify({
      email: ownerEmail,
      password: "password123",
      displayName: "SaaS Owner",
      role: "tenant_owner"
    })
  });
  const regOwnerData = await regOwnerRes.json();
  if (!regOwnerData.success) throw new Error("Failed to register owner");

  console.log("[3] Logging in tenant owner...");
  const loginOwnerRes = await fetch(`${API_URL}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-tenant-slug": tenantSlug },
    body: JSON.stringify({
      email: ownerEmail,
      password: "password123"
    })
  });
  const loginOwnerData = await loginOwnerRes.json();
  if (!loginOwnerData.success) throw new Error("Failed to log in owner");
  const ownerToken = loginOwnerData.data.token;

  // ==========================================
  // [Fase 6] API KEY & SECURITY
  // ==========================================
  console.log("\n--- FASE 6: API KEY & SECURITY ---");
  
  console.log("[4] Generating developer API token...");
  const genTokenRes = await fetch(`${API_URL}/api/v1/security/tokens`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${ownerToken}`
    },
    body: JSON.stringify({
      name: "Third-Party Developer Key",
      permissions: { read_campaigns: true, write_donations: true }
    })
  });
  const genTokenData = await genTokenRes.json();
  if (!genTokenData.success) throw new Error("Failed to generate token");
  const apiKey = genTokenData.token;
  console.log(`Generated API Key: ${apiKey}`);

  console.log("[5] Fetching API tokens list...");
  const getTokensRes = await fetch(`${API_URL}/api/v1/security/tokens`, {
    method: "GET",
    headers: {
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${ownerToken}`
    }
  });
  const getTokensData = await getTokensRes.json();
  console.log(`Tokens count: ${getTokensData.data.length}`);
  if (getTokensData.data.length === 0) throw new Error("API token not listed");

  console.log("[6] Verifying API Key authentication oncampaign list...");
  const apiAuthRes = await fetch(`${API_URL}/api/v1/campaigns/`, {
    method: "GET",
    headers: {
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${apiKey}`
    }
  });
  const apiAuthData = await apiAuthRes.json();
  if (!apiAuthData.success) throw new Error("API Key auth failed: " + JSON.stringify(apiAuthData));
  console.log("API Key Authenticated successfully!");

  // Blocklist Testing
  console.log("[7] Adding WhatsApp number to tenant blocklist...");
  const addBlockRes = await fetch(`${API_URL}/api/v1/security/blocklist`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${ownerToken}`
    },
    body: JSON.stringify({
      type: "whatsapp",
      value: testWaNum,
      note: "Spammer detected"
    })
  });
  const addBlockData = await addBlockRes.json();
  if (!addBlockData.success) throw new Error("Failed to add blocklist");
  const blocklistId = addBlockData.data.id;

  // Create test campaign first so we can checkout
  const initCampRes = await fetch(`${API_URL}/api/v1/campaigns/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${ownerToken}`
    },
    body: JSON.stringify({
      title: `Campaign Main ${testId}`,
      slug: campaignSlug(1),
      target: 10000000
    })
  });
  const initCampData = await initCampRes.json();
  if (!initCampData.success) throw new Error("Failed to create campaign: " + JSON.stringify(initCampData));

  console.log("[8] Verifying blocked WhatsApp number gets rejected on checkout...");
  const blockCheckoutRes = await fetch(`${API_URL}/api/v1/checkout/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug
    },
    body: JSON.stringify({
      campaignSlug: campaignSlug(1),
      name: "Budi Spammer",
      email: "spammer@gmail.com",
      whatsapp: testWaNum, // blocked WA
      nominal: 50000,
      paymentGateway: "midtrans",
      paymentMethod: "qris"
    })
  });
  const blockCheckoutData = await blockCheckoutRes.json();
  console.log(`Checkout Response (Expected 403 Blocked): Status ${blockCheckoutRes.status}, Error: ${blockCheckoutData.error}`);
  if (blockCheckoutRes.status !== 403) throw new Error("Blocklist checkout check failed");

  console.log("[9] Removing WhatsApp from blocklist...");
  const delBlockRes = await fetch(`${API_URL}/api/v1/security/blocklist/${blocklistId}`, {
    method: "DELETE",
    headers: {
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${ownerToken}`
    }
  });
  const delBlockData = await delBlockRes.json();
  if (!delBlockData.success) throw new Error("Failed to delete blocklist entry");

  console.log("[10] Checking checkout now succeeds after removing from blocklist...");
  const okCheckoutRes = await fetch(`${API_URL}/api/v1/checkout/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug
    },
    body: JSON.stringify({
      campaignSlug: campaignSlug(1),
      name: "Budi Donatur",
      email: "budi@gmail.com",
      whatsapp: testWaNum,
      nominal: 50000,
      paymentGateway: "midtrans",
      paymentMethod: "qris"
    })
  });
  const okCheckoutData = await okCheckoutRes.json();
  if (!okCheckoutData.success) throw new Error("Checkout failed: " + JSON.stringify(okCheckoutData));
  console.log("Checkout succeeded after whitelist!");

  console.log("[11] Verifying anti-spam duplicate checkout validation...");
  const dupCheckoutRes = await fetch(`${API_URL}/api/v1/checkout/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug
    },
    body: JSON.stringify({
      campaignSlug: campaignSlug(1),
      name: "Budi Donatur",
      email: "budi@gmail.com",
      whatsapp: testWaNum,
      nominal: 50000, // same campaign & same nominal within 60s
      paymentGateway: "midtrans",
      paymentMethod: "qris"
    })
  });
  const dupCheckoutData = await dupCheckoutRes.json();
  console.log(`Checkout Response (Expected 400 Duplicate): Status ${dupCheckoutRes.status}, Error: ${dupCheckoutData.error}`);
  if (dupCheckoutRes.status !== 400) throw new Error("Duplicate check failed");

  // ==========================================
  // [Fase 7] ANALYTICS & REPORTS
  // ==========================================
  console.log("\n--- FASE 7: ANALYTICS & REPORTS ---");

  console.log("[12] Creating UTM-tracked donation checkout...");
  const utmCheckoutRes = await fetch(`${API_URL}/api/v1/checkout/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug
    },
    body: JSON.stringify({
      campaignSlug: campaignSlug(1),
      name: "Budi Sosmed",
      email: "budi.sosmed@gmail.com",
      whatsapp: "628111111111",
      nominal: 150000,
      paymentGateway: "midtrans",
      paymentMethod: "qris",
      utm_source: "facebook",
      utm_medium: "cpc",
      utm_campaign: "promo_saas"
    })
  });
  const utmCheckoutData = await utmCheckoutRes.json();
  if (!utmCheckoutData.success) throw new Error("Failed to checkout with UTM");
  const utmInvoice = utmCheckoutData.data.invoiceId;

  console.log("[13] Confirming webhook payment for UTM donation...");
  const webRes = await fetch(`${API_URL}/api/v1/payments/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      invoiceId: utmInvoice,
      status: "SUCCESS"
    })
  });
  await webRes.json();

  console.log("[14] Testing UTM Analytics aggregation endpoint...");
  const utmStatsRes = await fetch(`${API_URL}/api/v1/analytics/utm`, {
    method: "GET",
    headers: {
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${ownerToken}`
    }
  });
  const utmStatsData = await utmStatsRes.json();
  console.log("UTM Analytics Aggregated Data:", JSON.stringify(utmStatsData));
  const hasUtm = utmStatsData.data.some(d => d.campaign === "promo_saas" && d.source === "facebook" && parseInt(d.count) === 1);
  if (!hasUtm) throw new Error("UTM Analytics failed to aggregate correctly");

  console.log("[15] Testing CSV Donations export endpoint...");
  const csvRes = await fetch(`${API_URL}/api/v1/analytics/export/donations`, {
    method: "GET",
    headers: {
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${ownerToken}`
    }
  });
  const csvText = await csvRes.text();
  console.log(`CSV Output Preview (Headers):\n${csvText.split("\n")[0]}`);
  console.log(`CSV Row Preview:\n${csvText.split("\n")[1]}`);
  if (!csvText.includes("Invoice ID") || !csvText.includes(utmInvoice)) {
    throw new Error("CSV Export validation failed");
  }

  console.log("[16] Testing printable HTML receipt endpoint...");
  const receiptRes = await fetch(`${API_URL}/api/v1/analytics/receipt/${utmInvoice}`, {
    method: "GET",
    headers: { "x-tenant-slug": tenantSlug }
  });
  const receiptHtml = await receiptRes.text();
  if (!receiptHtml.includes("Kuitansi Donasi Resmi") || !receiptHtml.includes(utmInvoice)) {
    throw new Error("HTML receipt render failed");
  }
  console.log("Printable HTML receipt loaded successfully!");

  console.log("[17] Testing bulk donation CSV import endpoint...");
  const csvDonationData = `Campaign,Donor Name,Email,WhatsApp,Nominal,Status,Payment Method\n${campaignSlug(1)},Andi Import,andi.import@gmail.com,628777777777,250000,SUCCESS,transfer`;
  const importDonRes = await fetch(`${API_URL}/api/v1/analytics/import/donations`, {
    method: "POST",
    headers: {
      "Content-Type": "text/csv",
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${ownerToken}`
    },
    body: csvDonationData
  });
  const importDonData = await importDonRes.json();
  console.log("Import Donations Response:", JSON.stringify(importDonData));
  if (!importDonData.success || importDonData.successCount !== 1) {
    throw new Error("Bulk donations CSV import failed: " + JSON.stringify(importDonData));
  }

  console.log("[18] Testing bulk contacts CSV import endpoint...");
  const csvContactData = `Contact Name,Email,Phone\nJohn Doe,john@doe.com,628123456789\nJane Smith,jane@smith.com,628987654321`;
  const importConRes = await fetch(`${API_URL}/api/v1/analytics/import/contacts`, {
    method: "POST",
    headers: {
      "Content-Type": "text/csv",
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${ownerToken}`
    },
    body: csvContactData
  });
  const importConData = await importConRes.json();
  console.log("Import Contacts Response:", JSON.stringify(importConData));
  if (!importConData.success || importConData.successCount !== 2) {
    throw new Error("Bulk contacts CSV import failed: " + JSON.stringify(importConData));
  }

  console.log("[19] Testing Swagger documentation endpoints...");
  const swaggerJsonRes = await fetch(`${API_URL}/docs/json`);
  const swaggerJson = await swaggerJsonRes.json();
  console.log("Swagger UI Title loaded:", swaggerJson.info.title);
  if (swaggerJson.info.title !== "Saas Donasi SaaS API Documentation") {
    throw new Error("Swagger OpenAPI specification failed to load");
  }
  console.log("Swagger OpenAPI specification verified successfully!");

  console.log("\n🚀 ALL SYSTEM TESTS FOR FASE 6 AND FASE 7 PASSED SUCCESSFULLY!");
}

runTest().catch(err => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
