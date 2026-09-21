// Standalone script: look up a ticket in the TSS_Tickets SharePoint list by its
// TicketCode and optionally delete it. Read-only by default; pass --delete to
// actually remove the item after it has been found and printed.
//
// Usage:
//   node scripts/sharepoint/check-delete-ticket.mjs TSS-202609-0022
//   node scripts/sharepoint/check-delete-ticket.mjs TSS-202609-0022 --delete
//
// Requires app-only Azure AD credentials with write access to the site,
// supplied via env vars. TSS_TARGET_SITE_URL is already set in the repo's
// root .env; add the following to a root .env.local (gitignored, not committed):
//   TSS_SP_TENANT_ID=<tenant-id>
//   TSS_SP_CLIENT_ID=<app-client-id>
//   TSS_SP_CLIENT_SECRET=<app-secret>
// Optional: TSS_TICKETS_LIST_TITLE (defaults to "TSS_Tickets").

import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDir, "..", "..");

dotenv.config({ path: path.join(repositoryRoot, ".env") });
const localResult = dotenv.config({ path: path.join(repositoryRoot, ".env.local"), override: true });
if (localResult.error && localResult.error.code !== "ENOENT") throw localResult.error;

const escapeOData = (value) => String(value).replace(/'/g, "''");

function parseArgs(argv) {
  const positional = argv.filter((arg) => !arg.startsWith("--"));
  return {
    ticketCode: positional[0],
    shouldDelete: argv.includes("--delete"),
  };
}

function loadConfig() {
  return {
    siteUrl: process.env.TSS_TARGET_SITE_URL || "",
    listTitle: process.env.TSS_TICKETS_LIST_TITLE || "TSS_Tickets",
    tenantId: process.env.TSS_SP_TENANT_ID || "",
    clientId: process.env.TSS_SP_CLIENT_ID || "",
    clientSecret: process.env.TSS_SP_CLIENT_SECRET || "",
    requestTimeoutMs: 15_000,
  };
}

function validateConfig(config) {
  const missing = [];
  if (!config.siteUrl) missing.push("TSS_TARGET_SITE_URL");
  if (!config.tenantId) missing.push("TSS_SP_TENANT_ID");
  if (!config.clientId) missing.push("TSS_SP_CLIENT_ID");
  if (!config.clientSecret) missing.push("TSS_SP_CLIENT_SECRET");
  return missing;
}

class SharePointTicketClient {
  constructor(config) {
    this.config = config;
    this.tokenCache = null;
  }

  async accessToken() {
    if (this.tokenCache && this.tokenCache.expiresAt > Date.now() + 60_000) return this.tokenCache.value;
    const siteOrigin = new URL(this.config.siteUrl).origin;
    const body = new URLSearchParams({
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      grant_type: "client_credentials",
      scope: `${siteOrigin}/.default`,
    });
    const tokenResponse = await fetch(
      `https://login.microsoftonline.com/${encodeURIComponent(this.config.tenantId)}/oauth2/v2.0/token`,
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body,
        signal: AbortSignal.timeout(this.config.requestTimeoutMs),
      },
    );
    const tokenBody = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !tokenBody.access_token) {
      const error = new Error(tokenBody.error_description || "Không lấy được SharePoint access token");
      error.status = tokenResponse.status;
      throw error;
    }
    this.tokenCache = {
      value: tokenBody.access_token,
      expiresAt: Date.now() + Number(tokenBody.expires_in || 3600) * 1000,
    };
    return this.tokenCache.value;
  }

  async api(apiPath, options = {}) {
    const token = await this.accessToken();
    const response = await fetch(`${this.config.siteUrl.replace(/\/$/, "")}/_api${apiPath}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json;odata=nometadata",
        ...(options.headers || {}),
      },
      signal: AbortSignal.timeout(this.config.requestTimeoutMs),
    });
    const responseBody = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = responseBody?.error?.message?.value || responseBody?.error?.message || `SharePoint HTTP ${response.status}`;
      const error = new Error(String(message));
      error.status = response.status;
      error.details = responseBody;
      throw error;
    }
    return responseBody;
  }

  async findByTicketCode(ticketCode) {
    const title = encodeURIComponent(this.config.listTitle.replace(/'/g, "''"));
    const filter = encodeURIComponent(`TicketCode eq '${escapeOData(ticketCode)}'`);
    const select = encodeURIComponent("Id,TicketCode,Title,Subject,CustomerCode,ProjectCode,Status");
    const body = await this.api(`/web/lists/getbytitle('${title}')/items?$select=${select}&$filter=${filter}&$top=1`);
    return body.value?.[0] || null;
  }

  async deleteItem(itemId) {
    const title = encodeURIComponent(this.config.listTitle.replace(/'/g, "''"));
    await this.api(`/web/lists/getbytitle('${title}')/items(${itemId})`, {
      method: "DELETE",
      headers: { "IF-MATCH": "*" },
    });
  }
}

async function main() {
  const { ticketCode, shouldDelete } = parseArgs(process.argv.slice(2));
  if (!ticketCode) {
    console.error("Thiếu mã ticket. Cách dùng: node scripts/sharepoint/check-delete-ticket.mjs <TicketCode> [--delete]");
    process.exitCode = 1;
    return;
  }

  const config = loadConfig();
  const missing = validateConfig(config);
  if (missing.length > 0) {
    console.error(`Thiếu biến môi trường: ${missing.join(", ")}`);
    console.error("Thêm các biến này vào file .env.local ở thư mục gốc repo (file này đã được .gitignore).");
    process.exitCode = 1;
    return;
  }

  const client = new SharePointTicketClient(config);

  console.log(`Đang tìm ticket "${ticketCode}" trong danh sách "${config.listTitle}"...`);
  const ticket = await client.findByTicketCode(ticketCode);

  if (!ticket) {
    console.log(`Không tìm thấy ticket "${ticketCode}".`);
    return;
  }

  console.log("Tìm thấy ticket:");
  console.log(JSON.stringify(ticket, null, 2));

  if (!shouldDelete) {
    console.log("\nChỉ kiểm tra (chưa xóa). Chạy lại với cờ --delete để xóa ticket này.");
    return;
  }

  console.log(`\nĐang xóa ticket Id=${ticket.Id} ("${ticket.TicketCode}")...`);
  await client.deleteItem(ticket.Id);
  console.log("Đã xóa ticket thành công.");
}

main().catch((error) => {
  console.error("Lỗi:", error.message);
  if (error.details) console.error(JSON.stringify(error.details, null, 2));
  process.exitCode = 1;
});
