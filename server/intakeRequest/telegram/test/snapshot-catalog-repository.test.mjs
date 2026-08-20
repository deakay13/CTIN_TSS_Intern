import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { SnapshotCatalogRepository } from "../repositories/snapshot-catalog-repository.mjs";

const snapshot = {
  schemaVersion: "1.0",
  customers: [{ id: 101, code: "KH-101", name: "Khách hàng SharePoint" }],
  projects: [{ id: 202, customerId: 101, code: "DA-202", name: "Dự án SharePoint" }],
  devices: [{ id: 303, projectId: 202, code: "TB-303", name: "Thiết bị SharePoint", serial: "SN-303" }],
  severities: [{ id: 404, code: "SEV-M", level: "Medium" }],
};

test("snapshot giữ nguyên ID SharePoint và quan hệ phân cấp sau restart", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "tss-catalog-snapshot-"));
  const filePath = path.join(directory, "catalog.local.json");
  try {
    const first = new SnapshotCatalogRepository(filePath, 60_000);
    await first.initialize();
    await first.replace(snapshot);
    const restarted = new SnapshotCatalogRepository(filePath, 60_000);
    await restarted.initialize();
    assert.equal((await restarted.listCustomers())[0].id, 101);
    assert.equal((await restarted.listProjects(101))[0].id, 202);
    assert.equal((await restarted.listDevices(202))[0].id, 303);
    assert.equal((await restarted.resolveSeverity("Medium")).id, 404);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test("snapshot từ chối project không thuộc customer", async () => {
  const repository = new SnapshotCatalogRepository("unused.local.json", 60_000);
  await assert.rejects(() => repository.replace({
    ...snapshot,
    projects: [{ ...snapshot.projects[0], customerId: 999 }],
  }), /Project không thuộc Customer/);
});

test("snapshot hết hạn không được dùng làm option", async () => {
  const repository = new SnapshotCatalogRepository("unused.local.json", 1);
  repository.snapshot = { ...snapshot, syncedAt: "2026-01-01T00:00:00.000Z" };
  await assert.rejects(() => repository.listCustomers(), /hết hạn/);
});
