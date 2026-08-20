import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { FileIntakeRepository } from "../repositories/file-intake-repository.mjs";

test("file repository giữ Intake sau khi khởi động lại bridge", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "tss-intake-"));
  const filePath = path.join(directory, "intake-requests.local.json");
  try {
    const first = new FileIntakeRepository(filePath);
    await first.initialize();
    const created = await first.create({ SourceMessageId: "telegram:file-test-1", Status: "New", Subject: "Kiểm thử lưu file" });
    const restarted = new FileIntakeRepository(filePath);
    await restarted.initialize();
    const persistedItem = await restarted.findBySourceMessageId("telegram:file-test-1");
    assert.equal(persistedItem.IntakeCode, created.IntakeCode);
    assert.equal(persistedItem.IntakeCode.endsWith(`-${persistedItem.Id}`), true);
    assert.equal(restarted.items.length, 1);
    assert.equal(JSON.parse(await fs.readFile(filePath, "utf8")).version, 1);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test("file repository từ chối IntakeCode không khớp Id", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "tss-intake-invalid-"));
  const filePath = path.join(directory, "intake-requests.local.json");
  try {
    await fs.writeFile(filePath, JSON.stringify({
      version: 1,
      nextId: 6,
      items: [{ Id: 5, IntakeCode: "INT-2026-4", SourceMessageId: "bad" }],
    }), "utf8");
    await assert.rejects(() => new FileIntakeRepository(filePath).initialize(), /IntakeCode.*Id 5/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
