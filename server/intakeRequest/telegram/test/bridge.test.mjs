import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { createBridgeServer } from "../http-server.mjs";
import { MemoryIntakeRepository } from "../repositories/memory-intake-repository.mjs";

const payload = {
  schemaVersion: "1.0",
  eventId: "telegram:1001",
  occurredAt: "2026-08-12T10:30:00.000Z",
  source: "Telegram",
  request: {
    externalRequestId: "TMS-TG-001",
    requestType: "Incident",
    subject: "Không đăng nhập được TMS",
    bodyOriginal: "Nguyễn Văn A | Công ty ABC | Không đăng nhập được TMS",
    contentHash: "sha256:test-1001",
    confirmedAt: "2026-08-12T10:30:00.000Z",
  },
  requester: {
    telegramChatId: "123", telegramUserId: "456", displayName: "Nguyễn Văn A", username: "nguyenvana",
    email: "", phone: "0980000000", organization: "Tên phía TMS không được tin cậy",
  },
  attachments: [],
  analysis: {
    title: "Không đăng nhập được TMS", summary: "Người dùng không đăng nhập được TMS.", category: "incident",
    ticketType: "Incident", severityLevel: "Medium", priorityProposal: "P3", routeProposal: "development",
    customerId: 10, projectId: 20, deviceId: 30,
    customerName: "Sai", projectName: "Sai", deviceName: "Sai", suggestedSerial: "Sai",
    missingInformation: [], confidence: "High", ruleId: "normal_incident_v1",
    llm: { used: true, model: "test" }, security: { redacted: false, promptInjection: false },
  },
};

const catalogRepository = {
  async listCustomers() { return [{ id: 10, code: "KH10", name: "Khách hàng SharePoint" }]; },
  async listProjects(customerId) { return Number(customerId) === 10 ? [{ id: 20, customerId: 10, code: "DA20", name: "Dự án SharePoint" }] : []; },
  async listDevices(projectId) { return Number(projectId) === 20 ? [{ id: 30, projectId: 20, code: "TB30", name: "Thiết bị SharePoint", serial: "SN-30" }] : []; },
  async resolveSeverity(level) { return level === "Medium" ? { id: 40, code: "SVRT-40", level } : undefined; },
};
const config = { apiKey: "bridge-test-key", sourceType: "Chat", storage: "memory", maxRequestBytes: 100_000 };

function request(port, method, path, body, key = "bridge-test-key") {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const req = http.request({ host: "127.0.0.1", port, path, method, headers: {
      "x-tss-intake-api-key": key,
      ...(data ? { "content-type": "application/json", "content-length": Buffer.byteLength(data) } : {}),
    } }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks)) }));
    });
    req.on("error", reject);
    req.end(data);
  });
}

async function withServer(run) {
  const repository = new MemoryIntakeRepository();
  const server = createBridgeServer({ config, repository, catalogRepository });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try { await run(server.address().port, repository); }
  finally { await new Promise((resolve) => server.close(resolve)); }
}

test("bridge preflight lookup TSS và tạo Intake idempotent", async () => withServer(async (port, repository) => {
  const first = await request(port, "POST", "/api/intake/telegram", payload);
  const replay = await request(port, "POST", "/api/intake/telegram", payload);
  assert.equal(first.status, 201);
  assert.equal(replay.status, 200);
  assert.equal(replay.body.intakeId, first.body.intakeId);
  assert.equal(replay.body.status, "Confirmed");
  assert.equal(repository.items.length, 1);
  const item = repository.items[0];
  assert.equal(first.body.status, "Confirmed");
  assert.equal(item.Status, "Confirmed");
  assert.equal(item.SuggestedCustomerIdId, 10);
  assert.equal(item.SuggestedProjectIdId, 20);
  assert.equal(item.SuggestedDeviceIdId, 30);
  assert.equal(item.SeverityIdId, 40);
  const analysis = JSON.parse(item.Note).analysis;
  assert.equal(analysis.customerName, "Khách hàng SharePoint");
  assert.equal(analysis.projectName, "Dự án SharePoint");
  assert.equal(analysis.deviceName, "Thiết bị SharePoint");
}));

test("bridge trả catalog phân cấp", async () => withServer(async (port) => {
  const customers = await request(port, "GET", "/api/catalog/customers");
  assert.equal(customers.body.items[0].id, 10);
  assert.equal(customers.body.source, "memory");
  assert.equal((await request(port, "GET", "/api/catalog/projects?customerId=10")).body.items[0].id, 20);
  assert.equal((await request(port, "GET", "/api/catalog/devices?projectId=20")).body.items[0].serial, "SN-30");
  assert.equal((await request(port, "GET", "/api/catalog/customers", undefined, "wrong-key")).status, 403);
}));

test("bridge từ chối payload thiếu eventId", async () => withServer(async (port, repository) => {
  const result = await request(port, "POST", "/api/intake/telegram", { ...payload, eventId: "" });
  assert.equal(result.status, 400);
  assert.equal(repository.items.length, 0);
}));

test("bridge từ chối Id và IntakeCode do TMS gửi", async () => withServer(async (port, repository) => {
  const withTmsId = await request(port, "POST", "/api/intake/telegram", { ...payload, Id: 999 });
  const withTmsCode = await request(port, "POST", "/api/intake/telegram", { ...payload, IntakeCode: "INT-TMS-999" });
  assert.equal(withTmsId.status, 400);
  assert.equal(withTmsCode.status, 400);
  assert.equal(repository.items.length, 0);
}));

test("bridge từ chối project không thuộc customer", async () => withServer(async (port, repository) => {
  const invalid = { ...payload, analysis: { ...payload.analysis, projectId: 999 } };
  const result = await request(port, "POST", "/api/intake/telegram", invalid);
  assert.equal(result.status, 400);
  assert.match(result.body.error.message, /projectId/);
  assert.equal(repository.items.length, 0);
}));
