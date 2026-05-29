"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUtmAnalytics = getUtmAnalytics;
exports.exportDonationsCsv = exportDonationsCsv;
exports.getReceiptHtml = getReceiptHtml;
exports.importDonations = importDonations;
exports.importContacts = importContacts;
const schema_js_1 = require("../db/schema.js");
const drizzle_orm_1 = require("drizzle-orm");
async function getUtmAnalytics(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        const stats = await request.tenantTx(async (tx) => {
            return await tx.select({
                source: (0, drizzle_orm_1.sql) `coalesce(${schema_js_1.donations.utmData}->>'utm_source', 'direct')`,
                medium: (0, drizzle_orm_1.sql) `coalesce(${schema_js_1.donations.utmData}->>'utm_medium', 'none')`,
                campaign: (0, drizzle_orm_1.sql) `coalesce(${schema_js_1.donations.utmData}->>'utm_campaign', 'none')`,
                count: (0, drizzle_orm_1.sql) `count(${schema_js_1.donations.id})::int`,
                totalNominal: (0, drizzle_orm_1.sql) `coalesce(sum(${schema_js_1.donations.nominal})::text, '0')`
            })
                .from(schema_js_1.donations)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.donations.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.donations.status, 1) // successful donations
            ))
                .groupBy((0, drizzle_orm_1.sql) `${schema_js_1.donations.utmData}->>'utm_source'`, (0, drizzle_orm_1.sql) `${schema_js_1.donations.utmData}->>'utm_medium'`, (0, drizzle_orm_1.sql) `${schema_js_1.donations.utmData}->>'utm_campaign'`);
        });
        return reply.send({
            success: true,
            data: stats
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
function sanitizeCsvCell(value) {
    if (!value)
        return "";
    const formulaChars = ["=", "+", "-", "@", "\t", "\r"];
    let sanitized = value;
    if (formulaChars.includes(sanitized.charAt(0))) {
        sanitized = "'" + sanitized;
    }
    return `"${sanitized.replace(/"/g, '""')}"`;
}
async function exportDonationsCsv(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        const donationList = await request.tenantTx(async (tx) => {
            return await tx.select()
                .from(schema_js_1.donations)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.donations.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.donations.status, 1)))
                .orderBy((0, drizzle_orm_1.sql) `${schema_js_1.donations.createdAt} DESC`);
        });
        // Generate CSV Header
        let csvContent = "Invoice ID,Campaign,Donor Name,Email,WhatsApp,Nominal,Payment Gateway,Payment Method,Date\n";
        // Populate CSV Rows
        for (const d of donationList) {
            const escapedName = sanitizeCsvCell(d.name);
            const escapedEmail = sanitizeCsvCell(d.email || "");
            const escapedWa = sanitizeCsvCell(d.whatsapp || "");
            const dateStr = d.createdAt ? new Date(d.createdAt).toISOString() : "";
            csvContent += `${d.invoiceId},${d.campaignId},${escapedName},${escapedEmail},${escapedWa},${d.nominal},${d.paymentGateway || ""},${d.paymentMethod || ""},${dateStr}\n`;
        }
        reply
            .header("Content-Type", "text/csv")
            .header("Content-Disposition", `attachment; filename="donations-${request.tenant.slug}.csv"`)
            .send(csvContent);
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
async function getReceiptHtml(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const { invoiceId } = request.params;
    if (!invoiceId) {
        return reply.status(400).send({ success: false, error: "Missing invoice ID" });
    }
    try {
        const donationRec = await request.tenantTx(async (tx) => {
            return await tx.select()
                .from(schema_js_1.donations)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.donations.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.donations.invoiceId, invoiceId)))
                .limit(1);
        });
        if (donationRec.length === 0) {
            return reply.status(404).send("<h3>Receipt / Donation not found</h3>");
        }
        const donation = donationRec[0];
        // Get campaign title
        const campaignRec = await request.tenantTx(async (tx) => {
            return await tx.select({ title: schema_js_1.campaigns.title })
                .from(schema_js_1.campaigns)
                .where((0, drizzle_orm_1.eq)(schema_js_1.campaigns.campaignId, donation.campaignId))
                .limit(1);
        });
        const campaignTitle = campaignRec[0]?.title || donation.campaignId;
        const nominalNum = parseFloat(donation.nominal);
        const dateStr = donation.createdAt ? new Date(donation.createdAt).toLocaleDateString("id-ID", {
            year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
        }) : "-";
        const paymentStatus = donation.status === 1 ? "SUKSES" : "PENDING";
        const statusClass = donation.status === 1 ? "status-success" : "status-pending";
        // Premium HTML Receipt Template
        const html = `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Kuitansi Resmi - ${donation.invoiceId}</title>
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600;800&display=swap" rel="stylesheet">
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: 'Outfit', sans-serif;
      background: linear-gradient(135deg, #f5f7fa 0%, #e4e8f0 100%);
      color: #1e293b;
      min-height: 100vh;
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 20px;
    }
    .receipt-container {
      background: rgba(255, 255, 255, 0.9);
      backdrop-filter: blur(10px);
      border-radius: 24px;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.6);
      width: 100%;
      max-width: 600px;
      padding: 40px;
      position: relative;
      overflow: hidden;
    }
    .receipt-container::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 8px;
      background: linear-gradient(90deg, #3b82f6 0%, #10b981 100%);
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 30px;
    }
    .logo-area h2 {
      font-weight: 800;
      background: linear-gradient(90deg, #3b82f6, #10b981);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      letter-spacing: -0.5px;
    }
    .logo-area p {
      font-size: 12px;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    .invoice-badge {
      text-align: right;
    }
    .invoice-badge h4 {
      font-size: 14px;
      color: #94a3b8;
      font-weight: 400;
    }
    .invoice-badge p {
      font-size: 20px;
      font-weight: 600;
      color: #0f172a;
    }
    .divider {
      height: 1px;
      background: #e2e8f0;
      margin: 24px 0;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      margin-bottom: 30px;
    }
    .meta-item h5 {
      font-size: 12px;
      color: #94a3b8;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 4px;
    }
    .meta-item p {
      font-size: 15px;
      font-weight: 600;
      color: #334155;
    }
    .status-badge {
      display: inline-block;
      padding: 6px 14px;
      border-radius: 50px;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.5px;
    }
    .status-success {
      background: #ecfdf5;
      color: #059669;
    }
    .status-pending {
      background: #fffbeb;
      color: #d97706;
    }
    .summary-card {
      background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
      color: #ffffff;
      border-radius: 16px;
      padding: 24px;
      margin-bottom: 30px;
      box-shadow: 0 10px 20px rgba(15, 23, 42, 0.15);
    }
    .summary-card h5 {
      font-size: 11px;
      text-transform: uppercase;
      color: #94a3b8;
      letter-spacing: 1px;
      margin-bottom: 8px;
    }
    .summary-card .amount {
      font-size: 32px;
      font-weight: 800;
      letter-spacing: -0.5px;
    }
    .summary-card .campaign {
      font-size: 14px;
      color: #cbd5e1;
      margin-top: 10px;
      border-top: 1px solid rgba(255,255,255,0.1);
      padding-top: 10px;
    }
    .details-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 30px;
    }
    .details-table td {
      padding: 12px 0;
      border-bottom: 1px solid #f1f5f9;
      font-size: 14px;
    }
    .details-table td.label {
      color: #64748b;
    }
    .details-table td.value {
      text-align: right;
      font-weight: 600;
      color: #334155;
    }
    .footer {
      text-align: center;
    }
    .footer p {
      font-size: 13px;
      color: #94a3b8;
      margin-bottom: 20px;
    }
    .print-btn {
      background: linear-gradient(90deg, #3b82f6 0%, #2563eb 100%);
      color: white;
      border: none;
      padding: 12px 30px;
      border-radius: 50px;
      font-family: 'Outfit', sans-serif;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 10px 20px rgba(59, 130, 246, 0.2);
      transition: all 0.3s ease;
    }
    .print-btn:hover {
      transform: translateY(-2px);
      box-shadow: 0 15px 25px rgba(59, 130, 246, 0.3);
    }
    @media print {
      body {
        background: white;
      }
      .receipt-container {
        box-shadow: none;
        border: none;
        padding: 0;
      }
      .print-btn {
        display: none;
      }
    }
  </style>
</head>
<body>
  <div class="receipt-container">
    <div class="header">
      <div class="logo-area">
        <h2>${request.tenant.name}</h2>
        <p>Kuitansi Donasi Resmi</p>
      </div>
      <div class="invoice-badge">
        <h4>ID Invoice</h4>
        <p>${donation.invoiceId}</p>
      </div>
    </div>
    <div class="divider"></div>
    <div class="meta-grid">
      <div class="meta-item">
        <h5>Tanggal Pembayaran</h5>
        <p>${dateStr}</p>
      </div>
      <div class="meta-item">
        <h5>Status Transaksi</h5>
        <span class="status-badge ${statusClass}">${paymentStatus}</span>
      </div>
    </div>
    <div class="summary-card">
      <h5>Nominal Donasi</h5>
      <div class="amount">Rp ${nominalNum.toLocaleString("id-ID")}</div>
      <div class="campaign">Kampanye: ${campaignTitle}</div>
    </div>
    <table class="details-table">
      <tr>
        <td class="label">Nama Donatur</td>
        <td class="value">${donation.name}</td>
      </tr>
      <tr>
        <td class="label">Kontak WhatsApp</td>
        <td class="value">${donation.whatsapp || "-"}</td>
      </tr>
      <tr>
        <td class="label">Email</td>
        <td class="value">${donation.email || "-"}</td>
      </tr>
      <tr>
        <td class="label">Metode Pembayaran</td>
        <td class="value">${donation.paymentMethod?.toUpperCase() || "-"} (${donation.paymentGateway?.toUpperCase() || "-"})</td>
      </tr>
      <tr>
        <td class="label">Keterangan Transfer</td>
        <td class="value">${donation.settlementType === "escrow" ? "Escrow Platform" : "Direct Settlement"}</td>
      </tr>
    </table>
    <div class="footer">
      <p>Terima kasih atas donasi Anda. Semoga mendapat berkah melimpah.</p>
      <button class="print-btn" onclick="window.print()">Cetak Kuitansi</button>
    </div>
  </div>
</body>
</html>
    `;
        reply.type("text/html").send(html);
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send("<h3>Internal Server Error</h3>");
    }
}
function parseCsv(csvText) {
    const lines = csvText.split(/\r?\n/).filter(line => line.trim().length > 0);
    if (lines.length < 2)
        return [];
    // Parse header
    const headers = parseCsvLine(lines[0]);
    const records = [];
    for (let i = 1; i < lines.length; i++) {
        const values = parseCsvLine(lines[i]);
        const record = {};
        headers.forEach((header, index) => {
            const cleanHeader = header.trim().replace(/^["']|["']$/g, '');
            const rawVal = values[index];
            record[cleanHeader] = rawVal ? rawVal.trim().replace(/^["']|["']$/g, '') : "";
        });
        records.push(record);
    }
    return records;
}
function parseCsvLine(line) {
    const result = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
            inQuotes = !inQuotes;
        }
        else if (char === ',' && !inQuotes) {
            result.push(current);
            current = "";
        }
        else {
            current += char;
        }
    }
    result.push(current);
    return result;
}
async function importDonations(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        let records = [];
        const contentType = request.headers["content-type"] || "";
        if (contentType.includes("text/csv")) {
            const bodyStr = request.body;
            if (!bodyStr || typeof bodyStr !== "string") {
                return reply.status(400).send({ success: false, error: "Empty or invalid CSV body" });
            }
            records = parseCsv(bodyStr);
        }
        else if (contentType.includes("application/json")) {
            const body = request.body;
            if (!Array.isArray(body)) {
                return reply.status(400).send({ success: false, error: "JSON body must be an array of records" });
            }
            records = body;
        }
        else {
            return reply.status(415).send({ success: false, error: "Unsupported Media Type. Must be text/csv or application/json" });
        }
        if (records.length === 0) {
            return reply.status(400).send({ success: false, error: "No records found to import" });
        }
        let successCount = 0;
        const errors = [];
        // Process records
        for (let idx = 0; idx < records.length; idx++) {
            const rec = records[idx];
            // Normalize keys (handle CSV case differences)
            const campaignId = rec.campaignId || rec.Campaign || rec["Campaign ID"] || rec["campaign_id"];
            const name = rec.name || rec["Donor Name"] || rec["nama"];
            const email = rec.email || rec.Email;
            const whatsapp = rec.whatsapp || rec.WhatsApp || rec.phone || rec.Phone;
            const nominal = rec.nominal || rec.Nominal || rec.amount || rec.Amount;
            const gateway = rec.paymentGateway || rec["Payment Gateway"] || rec.gateway || "manual";
            const method = rec.paymentMethod || rec["Payment Method"] || rec.method || "transfer";
            const statusRaw = rec.status || rec.Status;
            const createdAtRaw = rec.createdAt || rec.Date || rec.date;
            if (!campaignId || !name || !nominal) {
                errors.push(`Row ${idx + 1}: Missing required fields (campaignId, name, or nominal)`);
                continue;
            }
            // Check if campaign exists under tenant (check campaignId first, fallback to slug)
            const campaignRecord = await request.tenantTx(async (tx) => {
                const rows = await tx.select()
                    .from(schema_js_1.campaigns)
                    .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.campaigns.tenantId, request.tenant.id), (0, drizzle_orm_1.or)((0, drizzle_orm_1.eq)(schema_js_1.campaigns.campaignId, campaignId), (0, drizzle_orm_1.eq)(schema_js_1.campaigns.slug, campaignId))))
                    .limit(1);
                return rows[0];
            });
            if (!campaignRecord) {
                errors.push(`Row ${idx + 1}: Campaign ID or Slug '${campaignId}' not found under this tenant`);
                continue;
            }
            // Format fields
            const parsedNominal = parseFloat(nominal);
            if (isNaN(parsedNominal) || parsedNominal <= 0) {
                errors.push(`Row ${idx + 1}: Invalid nominal '${nominal}'`);
                continue;
            }
            const invoiceId = rec.invoiceId || rec["Invoice ID"] || rec.invoice_id || `INV-IMP-${Date.now().toString(36)}-${Math.floor(1000 + Math.random() * 9000)}`;
            const status = (statusRaw === "SUCCESS" || statusRaw === "1" || statusRaw === 1 || statusRaw === "sukses" || statusRaw === "Sukses") ? 1 : 0;
            const createdAt = createdAtRaw ? new Date(createdAtRaw) : new Date();
            await request.tenantTx(async (tx) => {
                await tx.insert(schema_js_1.donations).values({
                    tenantId: request.tenant.id,
                    campaignId: campaignRecord.campaignId,
                    invoiceId,
                    name,
                    email: email || null,
                    whatsapp: whatsapp || null,
                    nominal: parsedNominal.toString(),
                    mainDonate: parsedNominal.toString(),
                    status,
                    paymentGateway: gateway,
                    paymentMethod: method,
                    createdAt
                });
            });
            successCount++;
        }
        return reply.send({
            success: true,
            message: `Import completed. Successfully imported ${successCount} records.`,
            successCount,
            failedCount: errors.length,
            errors: errors.slice(0, 50) // limit errors output
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: "Failed to import donations: " + err.message });
    }
}
async function importContacts(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        let records = [];
        const contentType = request.headers["content-type"] || "";
        if (contentType.includes("text/csv")) {
            const bodyStr = request.body;
            if (!bodyStr || typeof bodyStr !== "string") {
                return reply.status(400).send({ success: false, error: "Empty or invalid CSV body" });
            }
            records = parseCsv(bodyStr);
        }
        else if (contentType.includes("application/json")) {
            const body = request.body;
            if (!Array.isArray(body)) {
                return reply.status(400).send({ success: false, error: "JSON body must be an array of records" });
            }
            records = body;
        }
        else {
            return reply.status(415).send({ success: false, error: "Unsupported Media Type. Must be text/csv or application/json" });
        }
        if (records.length === 0) {
            return reply.status(400).send({ success: false, error: "No records found to import" });
        }
        let successCount = 0;
        const errors = [];
        // Process records
        for (let idx = 0; idx < records.length; idx++) {
            const rec = records[idx];
            const name = rec.name || rec["Contact Name"] || rec["nama"];
            const email = rec.email || rec.Email;
            const phone = rec.phone || rec.Phone || rec.whatsapp || rec.WhatsApp;
            if (!name) {
                errors.push(`Row ${idx + 1}: Missing contact name`);
                continue;
            }
            await request.tenantTx(async (tx) => {
                await tx.insert(schema_js_1.contacts).values({
                    tenantId: request.tenant.id,
                    name,
                    email: email || null,
                    phone: phone || null
                });
            });
            successCount++;
        }
        return reply.send({
            success: true,
            message: `Import completed. Successfully imported ${successCount} contacts.`,
            successCount,
            failedCount: errors.length,
            errors: errors.slice(0, 50)
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: "Failed to import contacts: " + err.message });
    }
}
