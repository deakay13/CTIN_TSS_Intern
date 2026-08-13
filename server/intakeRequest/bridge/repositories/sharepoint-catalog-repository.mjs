const titlePath = (title) => encodeURIComponent(String(title).replace(/'/g, "''"));

export class SharePointCatalogRepository {
  constructor(sharePointClient, config) {
    this.client = sharePointClient;
    this.config = config;
  }

  async listCustomers() {
    const title = titlePath(this.config.customersListTitle);
    const body = await this.client.api(`/web/lists/getbytitle('${title}')/items?$select=Id,CustomerCode,CustomerName,Title,IsActive&$orderby=CustomerCode&$top=5000`);
    return (body.value || []).filter((item) => item.IsActive !== false).map((item) => ({
      id: Number(item.Id), code: String(item.CustomerCode || item.Title || item.Id), name: String(item.CustomerName || item.Title || item.CustomerCode || item.Id),
    }));
  }

  async listProjects(customerId) {
    const title = titlePath(this.config.projectsListTitle);
    const filter = encodeURIComponent(`CustomerIdId eq ${Number(customerId)}`);
    const body = await this.client.api(`/web/lists/getbytitle('${title}')/items?$select=Id,ProjectCode,ProjectName,Title,CustomerIdId,Status&$filter=${filter}&$orderby=ProjectCode&$top=5000`);
    return (body.value || []).filter((item) => !["Inactive", "Expired"].includes(String(item.Status))).map((item) => ({
      id: Number(item.Id), customerId: Number(item.CustomerIdId), code: String(item.ProjectCode || item.Title || item.Id), name: String(item.ProjectName || item.Title || item.ProjectCode || item.Id),
    }));
  }

  async listDevices(projectId) {
    const title = titlePath(this.config.devicesListTitle);
    const filter = encodeURIComponent(`ProjectIdId eq ${Number(projectId)}`);
    const body = await this.client.api(`/web/lists/getbytitle('${title}')/items?$select=Id,DeviceCode,DeviceName,SerialNumberNormalized,ProjectIdId,Status&$filter=${filter}&$orderby=DeviceCode&$top=5000`);
    return (body.value || []).filter((item) => !["Retired", "Returned"].includes(String(item.Status))).map((item) => ({
      id: Number(item.Id), projectId: Number(item.ProjectIdId), code: String(item.DeviceCode || item.Title || item.Id), name: String(item.DeviceName || item.DeviceCode || item.Id), serial: String(item.SerialNumberNormalized || ""),
    }));
  }

  async resolveSeverity(level) {
    const title = titlePath(this.config.severityListTitle);
    const escaped = String(level).trim().replace(/'/g, "''");
    const filter = encodeURIComponent(`Level eq '${escaped}'`);
    const body = await this.client.api(`/web/lists/getbytitle('${title}')/items?$select=Id,SeverityCode,Level&$filter=${filter}&$top=2`);
    if ((body.value || []).length !== 1) return undefined;
    const item = body.value[0];
    return { id: Number(item.Id), code: String(item.SeverityCode || item.Id), level: String(item.Level || level) };
  }
}
