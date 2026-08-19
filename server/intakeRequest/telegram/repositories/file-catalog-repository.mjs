import fs from "node:fs/promises";
import path from "node:path";

export class FileCatalogRepository {
  constructor(filePath) {
    this.filePath = path.resolve(filePath);
    this.customers = [];
    this.projects = [];
    this.devices = [];
    this.severities = [];
  }

  async initialize() {
    const source = JSON.parse(await fs.readFile(this.filePath, "utf8"));
    const customerIds = new Map();
    for (const project of source.projects || []) {
      const customerName = String(project.customerName || "Chưa xác định").trim();
      if (!customerIds.has(customerName)) customerIds.set(customerName, customerIds.size + 1);
      this.projects.push({
        id: Number(project.id),
        customerId: customerIds.get(customerName),
        code: String(project.code || project.id),
        name: String(project.projectName || project.code || project.id),
      });
    }
    this.customers = [...customerIds].map(([name, id]) => ({ id, code: `KH-${id}`, name }));
    this.devices = (source.assets || []).map((device) => ({
      id: Number(device.id),
      projectId: Number(device.supportProjectId),
      code: String(device.assetCode || device.id),
      name: String(device.assetName || device.assetCode || device.id),
      serial: String(device.serialNumber || ""),
    }));
    const severityById = new Map();
    for (const severity of source.severities || []) {
      severityById.set(Number(severity.id), { id: Number(severity.id), code: String(severity.code || severity.id), level: String(severity.level || severity.name || "") });
    }
    for (const policy of source.slaPolicies || []) {
      const id = Number(policy.severityId);
      if (id > 0 && !severityById.has(id)) severityById.set(id, { id, code: `SEV-${id}`, level: String(policy.severity || "") });
    }
    this.severities = [...severityById.values()];
  }

  async listCustomers() { return this.customers.map((item) => ({ ...item })); }
  async listProjects(customerId) { return this.projects.filter((item) => item.customerId === Number(customerId)).map((item) => ({ ...item })); }
  async listDevices(projectId) { return this.devices.filter((item) => item.projectId === Number(projectId)).map((item) => ({ ...item })); }
  async resolveSeverity(level) { return this.severities.find((item) => item.level.toLowerCase() === String(level).trim().toLowerCase()); }
}
