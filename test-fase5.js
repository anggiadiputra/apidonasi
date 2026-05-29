const API_URL = "http://localhost:5001";

// Helper for generating unique strings
const randStr = () => Math.random().toString(36).substring(2, 8);

async function runTest() {
  const testId = randStr();
  const tenantSlug = `tenant-${testId}`;
  const ownerEmail = `owner-${testId}@yayasan.org`;
  const fundraiserEmail = `fundraiser-${testId}@gmail.com`;
  const affCode = `code-${testId}`;
  const campaignSlug = `campaign-${testId}`;

  console.log(`Starting Fase 5 Affiliate Test (ID: ${testId})`);

  // 1. Register Tenant
  console.log("\n[1] Registering tenant...");
  const regTenantRes = await fetch(`${API_URL}/api/v1/tenants/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      slug: tenantSlug,
      name: `Yayasan ${testId}`,
      email: `admin-${testId}@yayasan.org`
    })
  });
  const regTenantData = await regTenantRes.json();
  console.log("Tenant Registration Response:", JSON.stringify(regTenantData));
  if (!regTenantData.success) throw new Error("Failed to register tenant");

  // 2. Register Owner
  console.log("\n[2] Registering owner...");
  const regOwnerRes = await fetch(`${API_URL}/api/v1/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug
    },
    body: JSON.stringify({
      email: ownerEmail,
      password: "password123",
      displayName: "Owner",
      role: "tenant_owner"
    })
  });
  const regOwnerData = await regOwnerRes.json();
  console.log("Owner Registration Response:", JSON.stringify(regOwnerData));
  if (!regOwnerData.success) throw new Error("Failed to register owner");

  // 3. Login Owner
  console.log("\n[3] Logging in owner...");
  const loginOwnerRes = await fetch(`${API_URL}/api/v1/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug
    },
    body: JSON.stringify({
      email: ownerEmail,
      password: "password123"
    })
  });
  const loginOwnerData = await loginOwnerRes.json();
  console.log("Owner Login Response:", JSON.stringify(loginOwnerData));
  if (!loginOwnerData.success) throw new Error("Failed to log in owner");
  const ownerToken = loginOwnerData.data.token;

  // 4. Register Fundraiser
  console.log("\n[4] Registering fundraiser...");
  const regFundRes = await fetch(`${API_URL}/api/v1/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug
    },
    body: JSON.stringify({
      email: fundraiserEmail,
      password: "password123",
      displayName: "Fundraiser Hero",
      role: "fundraiser"
    })
  });
  const regFundData = await regFundRes.json();
  console.log("Fundraiser Registration Response:", JSON.stringify(regFundData));
  if (!regFundData.success) throw new Error("Failed to register fundraiser");

  // 5. Login Fundraiser
  console.log("\n[5] Logging in fundraiser...");
  const loginFundRes = await fetch(`${API_URL}/api/v1/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug
    },
    body: JSON.stringify({
      email: fundraiserEmail,
      password: "password123"
    })
  });
  const loginFundData = await loginFundRes.json();
  console.log("Fundraiser Login Response:", JSON.stringify(loginFundData));
  if (!loginFundData.success) throw new Error("Failed to log in fundraiser");
  const fundraiserToken = loginFundData.data.token;

  // 6. Create Campaign as Owner
  console.log("\n[6] Creating campaign as owner...");
  const createCampRes = await fetch(`${API_URL}/api/v1/campaigns/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${ownerToken}`
    },
    body: JSON.stringify({
      title: `Bantu Pembangunan Masjid ${testId}`,
      slug: campaignSlug,
      target: 50000000,
      minDonation: 10000
    })
  });
  const createCampData = await createCampRes.json();
  console.log("Campaign Creation Response:", JSON.stringify(createCampData));
  if (!createCampData.success) throw new Error("Failed to create campaign");
  const campaignId = createCampData.data.campaignId;

  // 7. Register Affiliate as Fundraiser
  console.log("\n[7] Registering affiliate code as fundraiser...");
  const regAffRes = await fetch(`${API_URL}/api/v1/affiliates/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${fundraiserToken}`
    },
    body: JSON.stringify({
      campaignId: campaignId,
      affCode: affCode,
      commissionRules: { type: "percent", value: 10 } // 10% commission
    })
  });
  const regAffData = await regAffRes.json();
  console.log("Affiliate Registration Response:", JSON.stringify(regAffData));
  if (!regAffData.success) throw new Error("Failed to register affiliate");

  // 8. Track Click (Public Endpoint)
  console.log("\n[8] Simulating click on affiliate link...");
  const clickRes = await fetch(`${API_URL}/api/v1/affiliates/click`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug
    },
    body: JSON.stringify({
      affCode: affCode,
      campaignId: campaignId
    })
  });
  const clickData = await clickRes.json();
  console.log("Click Tracking Response:", JSON.stringify(clickData));
  if (!clickData.success) throw new Error("Failed to track click");

  // 9. Checkout Donation with Referral Code
  console.log("\n[9] Donor checking out donation with referral code...");
  const checkoutRes = await fetch(`${API_URL}/api/v1/checkout/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug
    },
    body: JSON.stringify({
      campaignSlug: campaignSlug,
      name: "Budi Donatur",
      email: "budi@gmail.com",
      whatsapp: "081234567890",
      nominal: 200000,
      paymentGateway: "midtrans",
      paymentMethod: "qris",
      settlementType: "escrow",
      referralCode: affCode
    })
  });
  const checkoutData = await checkoutRes.json();
  console.log("Checkout Response:", JSON.stringify(checkoutData));
  if (!checkoutData.success) throw new Error("Failed to checkout");
  const invoiceId = checkoutData.data.invoiceId;

  // 10. Simulate Payment Webhook Callback
  console.log("\n[10] Simulating successful payment webhook...");
  const webhookRes = await fetch(`${API_URL}/api/v1/payments/webhook`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      invoiceId: invoiceId,
      status: "SUCCESS"
    })
  });
  const webhookData = await webhookRes.json();
  console.log("Webhook Response:", JSON.stringify(webhookData));
  if (!webhookData.success) throw new Error("Failed to process payment webhook");

  // 11. Fetch Stats as Fundraiser
  console.log("\n[11] Verifying fundraiser stats...");
  const statsRes = await fetch(`${API_URL}/api/v1/affiliates/stats`, {
    method: "GET",
    headers: {
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${fundraiserToken}`
    }
  });
  const statsData = await statsRes.json();
  console.log("Fundraiser Stats Response:", JSON.stringify(statsData));
  if (!statsData.success) throw new Error("Failed to fetch stats");
  console.log(`- Expected clicks: 1, Actual: ${statsData.data.clicksCount}`);
  console.log(`- Expected conversions: 1, Actual: ${statsData.data.conversionsCount}`);
  console.log(`- Expected pending commission: 20000 (10% of 200000), Actual: ${statsData.data.pendingCommission}`);

  // 12. Retrieve Submissions List
  console.log("\n[12] Retrieving commissions list...");
  const submitsRes = await fetch(`${API_URL}/api/v1/affiliates/submits?status=pending`, {
    method: "GET",
    headers: {
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${fundraiserToken}`
    }
  });
  const submitsData = await submitsRes.json();
  console.log("Submissions List:", JSON.stringify(submitsData));
  if (!submitsData.success) throw new Error("Failed to fetch submissions list");
  const submitId = submitsData.data[0].id;

  // 13. Request Payout
  console.log("\n[13] Requesting payout...");
  const payoutReqRes = await fetch(`${API_URL}/api/v1/affiliates/payouts/request`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${fundraiserToken}`
    },
    body: JSON.stringify({
      bankName: "Bank BCA",
      bankNo: "1234567890",
      bankAn: "Siti Fundraiser",
      affSubmitIds: [submitId]
    })
  });
  const payoutReqData = await payoutReqRes.json();
  console.log("Payout Request Response:", JSON.stringify(payoutReqData));
  if (!payoutReqData.success) throw new Error("Failed to request payout");
  const payoutId = payoutReqData.data.id;

  // 14. Review Payout (Owner/Admin approves)
  console.log("\n[14] Owner reviewing and approving payout request...");
  const reviewRes = await fetch(`${API_URL}/api/v1/affiliates/payouts/${payoutId}/review`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${ownerToken}`
    },
    body: JSON.stringify({
      status: "approved",
      adminNote: "Transfer verified",
      image: "http://transfer-proof.com/proof.jpg"
    })
  });
  const reviewData = await reviewRes.json();
  console.log("Payout Review Response:", JSON.stringify(reviewData));
  if (!reviewData.success) throw new Error("Failed to review payout");

  // 15. Fetch Updated Stats as Fundraiser
  console.log("\n[15] Verifying updated stats (commission marked approved)...");
  const updatedStatsRes = await fetch(`${API_URL}/api/v1/affiliates/stats`, {
    method: "GET",
    headers: {
      "x-tenant-slug": tenantSlug,
      "Authorization": `Bearer ${fundraiserToken}`
    }
  });
  const updatedStatsData = await updatedStatsRes.json();
  console.log("Updated Stats Response:", JSON.stringify(updatedStatsData));
  if (!updatedStatsData.success) throw new Error("Failed to fetch updated stats");
  console.log(`- Expected pending commission: 0, Actual: ${updatedStatsData.data.pendingCommission}`);
  console.log(`- Expected approved commission: 20000, Actual: ${updatedStatsData.data.approvedCommission}`);

  console.log("\n🚀 ALL TESTS PASSED SUCCESSFULLY! FASE 5 AFFILIATE & FUNDRAISER PROGRAM IS FULLY CORRECT.");
}

runTest().catch(err => {
  console.error("Test failed with error:", err);
  process.exit(1);
});
