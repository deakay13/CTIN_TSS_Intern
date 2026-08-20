import fs from "node:fs/promises";
import path from "node:path";

const FILE_VERSION = 1;
const positiveId = (value) => Number.isSafeInteger(Number(value)) && Number(value) > 0;
const normalizedText = (value) => String(value ?? "").trim();
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
const invalidSnapshot = (message) => {
  const error = new Error(message);
  error.status = 400;
  return error;
};

function normalizeSnapshot(input, syncedAt = new Date().toISOString()) {
  if (!input || typeof input !== "object" || input.schemaVersion !== "1.0") {
    throw invalidSnapshot("Catalog snapshot không đúng schema 1.0");
  }
  const arrays = ["customers", "projects", "devices", "severities"];
  for (const field of arrays) {
    if (!Array.isArray(input[field])) throw invalidSnapshot(`Catalog snapshot thiếu ${field}`);
  }

  const customers = input.customers.map((item) => ({
    id: Number(item.id), code: normalizedText(item.code), name: normalizedText(item.name), phone: normalizedText(item.phone), email: normalizedText(item.email),
  }));
  const projects = input.projects.map((item) => ({
    id: Number(item.id), customerId: Number(item.customerId), code: normalizedText(item.code), name: normalizedText(item.name),
  }));
  const devices = input.devices.map((item) => ({
    id: Number(item.id), projectId: Number(item.projectId), code: normalizedText(item.code), name: normalizedText(item.name), serial: normalizedText(item.serial),
  }));
  const severities = input.severities.map((item) => ({
    id: Number(item.id), code: normalizedText(item.code), level: normalizedText(item.level),
  }));
  if (!customers.length || !projects.length || !severities.length) {
    throw invalidSnapshot("Catalog snapshot phải có Customer, Project và Severity");
  }

  for (const [name, items] of Object.entries({ customers, projects, devices, severities })) {
    const ids = new Set();
    for (const item of items) {
      if (!positiveId(item.id) || ids.has(item.id)) throw invalidSnapshot(`${name} có Id SharePoint không hợp lệ hoặc bị trùng`);
      ids.add(item.id);
    }
  }
  const customerIds = new Set(customers.map((item) => item.id));
  const projectIds = new Set(projects.map((item) => item.id));
  if (projects.some((item) => !customerIds.has(item.customerId))) throw invalidSnapshot("Project không thuộc Customer trong snapshot");
  if (devices.some((item) => !projectIds.has(item.projectId))) throw invalidSnapshot("Device không thuộc Project trong snapshot");
  if (customers.some((item) => !item.code || !item.name) || projects.some((item) => !item.code || !item.name)
    || devices.some((item) => !item.code || !item.name) || severities.some((item) => !item.level)) {
    throw invalidSnapshot("Catalog snapshot thiếu mã hoặc tên bắt buộc");
  }

  return { version: FILE_VERSION, source: "sharepoint-snapshot", syncedAt, customers, projects, devices, severities };
}

function pageOf(items, { query = "", page = 1, pageSize = DEFAULT_PAGE_SIZE } = {}) {
  const normalizedQuery = normalizedText(query).toLocaleLowerCase();
  const filtered = normalizedQuery
    ? items.filter((item) => Object.values(item).some((value) => normalizedText(value).toLocaleLowerCase().includes(normalizedQuery)))
    : items;
  const safePageSize = Math.min(Math.max(Number(pageSize) || DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
  const safePage = Math.max(Number(page) || 1, 1);
  const start = (safePage - 1) * safePageSize;
  return {
    items: filtered.slice(start, start + safePageSize).map((item) => ({ ...item })),
    page: safePage,
    pageSize: safePageSize,
    total: filtered.length,
    hasNext: start + safePageSize < filtered.length,
  };
}

export class SnapshotCatalogRepository {
  constructor(filePath, maxAgeMs) {
    this.filePath = path.resolve(filePath);
    this.maxAgeMs = Number(maxAgeMs);
    this.source = "sharepoint-snapshot";
    this.snapshot = null;
    this.writeQueue = Promise.resolve();
  }

  get capturedAt() { return this.snapshot?.syncedAt; }

  async initialize() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const document = JSON.parse(await fs.readFile(this.filePath, "utf8"));
      if (document?.version !== FILE_VERSION || document?.source !== this.source) throw new Error("định dạng catalog snapshot không hợp lệ");
      this.snapshot = normalizeSnapshot({ schemaVersion: "1.0", ...document }, document.syncedAt);
    } catch (error) {
      if (error.code !== "ENOENT") throw new Error(`Không thể đọc catalog snapshot: ${error.message}`);
    }
  }

  async replace(input) {
    const snapshot = normalizeSnapshot(input);
    const serialized = `${JSON.stringify(snapshot, null, 2)}\n`;
    const write = this.writeQueue.then(async () => {
      const temporaryPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
      await fs.writeFile(temporaryPath, serialized, { encoding: "utf8", mode: 0o600 });
      await fs.rename(temporaryPath, this.filePath);
      this.snapshot = snapshot;
    });
    this.writeQueue = write.catch(() => {});
    await write;
    return snapshot;
  }

  requireFreshSnapshot() {
    if (!this.snapshot) {
      const error = new Error("TSS chưa đồng bộ catalog SharePoint sang bridge");
      error.status = 503;
      throw error;
    }
    const age = Date.now() - Date.parse(this.snapshot.syncedAt);
    if (!Number.isFinite(age) || age > this.maxAgeMs) {
      const error = new Error("Catalog SharePoint snapshot đã hết hạn; hãy mở lại trang TSS để đồng bộ");
      error.status = 503;
      throw error;
    }
    return this.snapshot;
  }

  async listCustomers() { return this.requireFreshSnapshot().customers.map((item) => ({ ...item })); }
  async listProjects(customerId) { return this.requireFreshSnapshot().projects.filter((item) => item.customerId === Number(customerId)).map((item) => ({ ...item })); }
  async listDevices(projectId) { return this.requireFreshSnapshot().devices.filter((item) => item.projectId === Number(projectId)).map((item) => ({ ...item })); }
  async listCustomersPage(options) { return pageOf(this.requireFreshSnapshot().customers, options); }
  async listProjectsPage(customerId, options) { return pageOf(this.requireFreshSnapshot().projects.filter((item) => item.customerId === Number(customerId)), options); }
  async listDevicesPage(projectId, options) { return pageOf(this.requireFreshSnapshot().devices.filter((item) => item.projectId === Number(projectId)), options); }
  async resolveSeverity(level) { return this.requireFreshSnapshot().severities.find((item) => item.level.toLowerCase() === normalizedText(level).toLowerCase()); }
}

export { normalizeSnapshot };
