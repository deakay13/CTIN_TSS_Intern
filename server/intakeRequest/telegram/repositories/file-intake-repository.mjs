import fs from "node:fs/promises";
import path from "node:path";

const FILE_VERSION = 1;

function validDocument(document) {
  return document && typeof document === "object" && !Array.isArray(document)
    && document.version === FILE_VERSION && Array.isArray(document.items)
    && Number.isSafeInteger(document.nextId) && document.nextId > 0;
}

function validateStoredItems(items) {
  const ids = new Set();
  let maxId = 0;
  for (const item of items) {
    const id = Number(item?.Id);
    if (!Number.isSafeInteger(id) || id <= 0 || ids.has(id)) throw new Error("Id Intake không hợp lệ hoặc bị trùng");
    if (!new RegExp(`^INT-\\d{4}-${id}$`).test(String(item?.IntakeCode ?? ""))) {
      throw new Error(`IntakeCode không khớp Id ${id}`);
    }
    ids.add(id);
    maxId = Math.max(maxId, id);
  }
  return maxId;
}

export class FileIntakeRepository {
  constructor(filePath) {
    this.filePath = path.resolve(filePath);
    this.items = [];
    this.nextId = 1;
    this.writeQueue = Promise.resolve();
  }

  async initialize() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const document = JSON.parse(await fs.readFile(this.filePath, "utf8"));
      if (!validDocument(document)) throw new Error("định dạng file Intake không hợp lệ");
      const maxId = validateStoredItems(document.items);
      this.items = document.items;
      this.nextId = Math.max(document.nextId, maxId + 1);
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw new Error(`Không thể đọc TSS Intake data file: ${error.message}`);
      }
      await this.persist();
    }
  }

  async findBySourceMessageId(sourceMessageId) {
    return this.items.find((item) => item.SourceMessageId === sourceMessageId);
  }

  async list() {
    return this.items.map((item) => ({ ...item }));
  }

  async removeById(id) {
    const numericId = Number(id);
    const index = this.items.findIndex((item) => Number(item.Id) === numericId);
    if (index < 0) return false;
    this.items.splice(index, 1);
    await this.persist();
    return true;
  }

  async create(fields) {
    const id = this.nextId;
    this.nextId += 1;
    const { Id: _id, ID: _legacyId, IntakeCode: _intakeCode, ...safeFields } = fields;
    const item = { ...safeFields, Id: id, IntakeCode: `INT-${new Date().getUTCFullYear()}-${id}` };
    this.items.push(item);
    await this.persist();
    return item;
  }

  async persist() {
    const snapshot = JSON.stringify({ version: FILE_VERSION, nextId: this.nextId, items: this.items }, null, 2);
    const write = this.writeQueue.then(async () => {
      const temporaryPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
      await fs.writeFile(temporaryPath, `${snapshot}\n`, { encoding: "utf8", mode: 0o600 });
      await fs.rename(temporaryPath, this.filePath);
    });
    this.writeQueue = write.catch(() => {});
    return write;
  }
}
