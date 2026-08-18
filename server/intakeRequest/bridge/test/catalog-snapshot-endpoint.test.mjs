import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createBridgeServer } from "../http-server.mjs";
import { MemoryIntakeRepository } from "../repositories/memory-intake-repository.mjs";
import { SnapshotCatalogRepository } from "../repositories/snapshot-catalog-repository.mjs";

const snapshot = {
  schemaVersion: "1.0",
  customers: [{ id: 11, code: "KH-11", name: "Khách hàng" }],
  projects: [{ id: 22, customerId: 11, code: "DA-22", name: "Dự án" }],
  devices: [{ id: 33, projectId: 22, code: "TB-33", name: "Thiết bị", serial: "SN-33" }],
  severities: [{ id: 44, code: "SEV-M", level: "Medium" }],
};

function request(port, method, route, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : undefined;
    const req = http.request({ host: "127.0.0.1", port, path: route, method, headers: {
      ...headers,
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

test("TSS page đẩy snapshot, sau đó TMS đọc đúng ID SharePoint", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "tss-catalog-endpoint-"));
  const catalog = new SnapshotCatalogRepository(path.join(directory, "catalog.local.json"), 60_000);
  await catalog.initialize();
  const config = {
    apiKey: "key", storage: "file", sourceType: "Chat", maxRequestBytes: 100_000,
    catalogSyncOrigin: "https://ctinhn.sharepoint.com",
  };
  const server = createBridgeServer({ config, repository: new MemoryIntakeRepository(), catalogRepository: catalog });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const port = server.address().port;
    const forbidden = await request(port, "POST", "/api/catalog/snapshot", snapshot, { origin: "https://example.com" });
    assert.equal(forbidden.status, 403);
    const synced = await request(port, "POST", "/api/catalog/snapshot", snapshot, { origin: "https://ctinhn.sharepoint.com" });
    assert.equal(synced.status, 200);
    const customers = await request(port, "GET", "/api/catalog/customers", undefined, { "x-tss-intake-api-key": "key" });
    assert.equal(customers.body.source, "sharepoint-snapshot");
    assert.equal(customers.body.items[0].id, 11);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(directory, { recursive: true, force: true });
  }
});
