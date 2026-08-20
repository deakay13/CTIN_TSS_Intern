const titlePath = (title) => encodeURIComponent(String(title).replace(/'/g, "''"));
const queryText = (value) => String(value ?? "").trim().replace(/'/g, "''");
const pageOptions = (options = {}) => ({
  query: String(options.query ?? "").trim(),
  page: Math.max(Number(options.page) || 1, 1),
  pageSize: Math.min(Math.max(Number(options.pageSize) || 20, 1), 50),
});
const pageResult = (items, page, pageSize) => ({
  items: items.slice(0, pageSize), page, pageSize, total: null, hasNext: items.length > pageSize,
});

export class SharePointCatalogRepository {
  constructor(sharePointClient, config) {
    this.client = sharePointClient;
    this.config = config;
  }

  async listCustomers() {
    const title = titlePath(this.config.customersListTitle);
    const body = await this.client.api(`/web/lists/getbytitle('${title}')/items?$select=Id,CustomerCode,CustomerName,CustomerPhone,CustomerEmail,Title,IsActive&$orderby=CustomerCode&$top=5000`);
    return (body.value || []).filter((item) => item.IsActive !== false).map((item) => ({
      id: Number(item.Id), code: String(item.CustomerCode || item.Title || item.Id), name: String(item.CustomerName || item.Title || item.CustomerCode || item.Id), phone: String(item.CustomerPhone || ""), email: String(item.CustomerEmail || ""),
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

  async listCustomersPage(options) {
    const { query, page, pageSize } = pageOptions(options);
    const title = titlePath(this.config.customersListTitle);
    const search = query ? `&$filter=${encodeURIComponent(`IsActive ne 0 and (substringof('${queryText(query)}',CustomerCode) or substringof('${queryText(query)}',CustomerName) or substringof('${queryText(query)}',Title))`)}` : "&$filter=IsActive ne 0";
    const body = await this.client.api(`/web/lists/getbytitle('${title}')/items?$select=Id,CustomerCode,CustomerName,CustomerPhone,CustomerEmail,Title,IsActive&$orderby=CustomerCode&$top=${pageSize + 1}&$skip=${(page - 1) * pageSize}${search}`);
    const items = (body.value || []).filter((item) => item.IsActive !== false).map((item) => ({ id: Number(item.Id), code: String(item.CustomerCode || item.Title || item.Id), name: String(item.CustomerName || item.Title || item.CustomerCode || item.Id), phone: String(item.CustomerPhone || ""), email: String(item.CustomerEmail || "") }));
    return pageResult(items, page, pageSize);
  }

  async listProjectsPage(customerId, options) {
    const { query, page, pageSize } = pageOptions(options);
    const title = titlePath(this.config.projectsListTitle);
    const search = query ? ` and (substringof('${queryText(query)}',ProjectCode) or substringof('${queryText(query)}',ProjectName) or substringof('${queryText(query)}',Title))` : "";
    const filter = encodeURIComponent(`CustomerIdId eq ${Number(customerId)} and Status ne 'Inactive' and Status ne 'Expired'${search}`);
    const body = await this.client.api(`/web/lists/getbytitle('${title}')/items?$select=Id,ProjectCode,ProjectName,Title,CustomerIdId,Status&$filter=${filter}&$orderby=ProjectCode&$top=${pageSize + 1}&$skip=${(page - 1) * pageSize}`);
    const items = (body.value || []).filter((item) => !["Inactive", "Expired"].includes(String(item.Status))).map((item) => ({ id: Number(item.Id), customerId: Number(item.CustomerIdId), code: String(item.ProjectCode || item.Title || item.Id), name: String(item.ProjectName || item.Title || item.ProjectCode || item.Id) }));
    return pageResult(items, page, pageSize);
  }

  async listDevicesPage(projectId, options) {
    const { query, page, pageSize } = pageOptions(options);
    const title = titlePath(this.config.devicesListTitle);
    const search = query ? ` and (substringof('${queryText(query)}',DeviceCode) or substringof('${queryText(query)}',DeviceName) or substringof('${queryText(query)}',SerialNumberNormalized))` : "";
    const filter = encodeURIComponent(`ProjectIdId eq ${Number(projectId)} and Status ne 'Retired' and Status ne 'Returned'${search}`);
    const body = await this.client.api(`/web/lists/getbytitle('${title}')/items?$select=Id,DeviceCode,DeviceName,SerialNumberNormalized,ProjectIdId,Status&$filter=${filter}&$orderby=DeviceCode&$top=${pageSize + 1}&$skip=${(page - 1) * pageSize}`);
    const items = (body.value || []).filter((item) => !["Retired", "Returned"].includes(String(item.Status))).map((item) => ({ id: Number(item.Id), projectId: Number(item.ProjectIdId), code: String(item.DeviceCode || item.Title || item.Id), name: String(item.DeviceName || item.DeviceCode || item.Id), serial: String(item.SerialNumberNormalized || "") }));
    return pageResult(items, page, pageSize);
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
