const escapeOData = (value) => String(value).replace(/'/g, "''");

export class SharePointIntakeRepository {
  constructor(config, fetchImpl = fetch) {
    this.config = config;
    this.fetch = fetchImpl;
    this.tokenCache = null;
    this.entityType = null;
  }

  async request(url, options = {}) {
    const response = await this.fetch(url, {
      ...options,
      signal: AbortSignal.timeout(this.config.requestTimeoutMs),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = body?.error?.message?.value || body?.error?.message || `SharePoint HTTP ${response.status}`;
      const error = new Error(String(message));
      error.status = response.status;
      error.details = body;
      throw error;
    }
    return body;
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
    const tokenResponse = await this.fetch(
      `https://login.microsoftonline.com/${encodeURIComponent(this.config.tenantId)}/oauth2/v2.0/token`,
      { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body,
        signal: AbortSignal.timeout(this.config.requestTimeoutMs) },
    );
    const tokenBody = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !tokenBody.access_token) {
      const error = new Error(tokenBody.error_description || "Không lấy được SharePoint access token");
      error.status = tokenResponse.status;
      throw error;
    }
    this.tokenCache = { value: tokenBody.access_token, expiresAt: Date.now() + Number(tokenBody.expires_in || 3600) * 1000 };
    return this.tokenCache.value;
  }

  async api(path, options = {}) {
    const token = await this.accessToken();
    return this.request(`${this.config.siteUrl.replace(/\/$/, "")}/_api${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json;odata=nometadata",
        ...(options.headers || {}),
      },
    });
  }

  async initialize() {
    const title = encodeURIComponent(this.config.listTitle.replace(/'/g, "''"));
    const body = await this.api(`/web/lists/getbytitle('${title}')?$select=ListItemEntityTypeFullName`);
    this.entityType = body.ListItemEntityTypeFullName;
  }

  async findBySourceMessageId(sourceMessageId) {
    const title = encodeURIComponent(this.config.listTitle.replace(/'/g, "''"));
    const filter = encodeURIComponent(`SourceMessageId eq '${escapeOData(sourceMessageId)}'`);
    const body = await this.api(`/web/lists/getbytitle('${title}')/items?$select=Id,IntakeCode,Status,SourceMessageId&$filter=${filter}&$top=1`);
    return body.value?.[0];
  }

  async create(fields) {
    if (!this.entityType) await this.initialize();
    const title = encodeURIComponent(this.config.listTitle.replace(/'/g, "''"));
    const { Id: _id, ID: _legacyId, IntakeCode: _intakeCode, ...safeFields } = fields;
    const response = await this.api(`/web/lists/getbytitle('${title}')/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json;odata=verbose" },
      body: JSON.stringify({ __metadata: { type: this.entityType }, ...safeFields, IntakeCode: `INT-${new Date().getUTCFullYear()}-TMP-${Date.now() % 100000}` }),
    });
    const item = response.d || response;
    const id = Number(item.Id || item.ID);
    if (!Number.isSafeInteger(id)) throw new Error("SharePoint không trả về ID Intake hợp lệ");
    const finalCode = `INT-${new Date().getUTCFullYear()}-${id}`;
    await this.api(`/web/lists/getbytitle('${title}')/items(${id})`, {
      method: "POST",
      headers: { "Content-Type": "application/json;odata=verbose", "IF-MATCH": "*", "X-HTTP-Method": "MERGE" },
      body: JSON.stringify({ __metadata: { type: this.entityType }, IntakeCode: finalCode }),
    });
    return { ...safeFields, Id: id, IntakeCode: finalCode };
  }
}
