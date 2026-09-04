const integer = (name, fallback) => {
  const parsed = Number.parseInt(process.env[name] || "", 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export function loadBridgeConfig() {
  return {
    host: process.env.TSS_INTAKE_BRIDGE_HOST || "127.0.0.1",
    // Keep the backend default aligned with TSS_INTAKE_BRIDGE_URL and the
    // documented local bridge port. An unset port must not silently make the
    // SPFx page call a different listener.
    port: integer("TSS_INTAKE_BRIDGE_PORT", 3301),
    apiKey: process.env.TSS_INTAKE_API_KEY || "",
    storage: String(process.env.TSS_INTAKE_STORAGE || "file").trim().toLowerCase(),
    dataFile: process.env.TSS_INTAKE_DATA_FILE || "server/intakeRequest/telegram/data/intake-requests.local.json",
    catalogFile: process.env.TSS_CATALOG_DATA_FILE || "src/features/supportMock/data/catalog.json",
    catalogSnapshotFile: process.env.TSS_CATALOG_SNAPSHOT_FILE || "server/intakeRequest/telegram/data/catalog-snapshot.local.json",
    catalogSnapshotMaxAgeMs: integer("TSS_CATALOG_SNAPSHOT_MAX_AGE_MS", 24 * 60 * 60 * 1000),
    catalogSyncOrigin: process.env.TSS_CATALOG_SYNC_ORIGIN || "",
    sourceType: process.env.TSS_INTAKE_SOURCE_TYPE || "",
    siteUrl: process.env.TSS_TARGET_SITE_URL || "",
    listTitle: process.env.TSS_INTAKE_REQUESTS_LIST_TITLE || "",
    customersListTitle: process.env.TSS_CUSTOMERS_LIST_TITLE || "TSS_Customers",
    projectsListTitle: process.env.TSS_PROJECTS_LIST_TITLE || "TSS_Projects",
    devicesListTitle: process.env.TSS_DEVICES_LIST_TITLE || "TSS_Devices",
    severityListTitle: process.env.TSS_SEVERITY_LIST_TITLE || "TSS_Severity",
    tenantId: process.env.TSS_SP_TENANT_ID || "",
    clientId: process.env.TSS_SP_CLIENT_ID || "",
    clientSecret: process.env.TSS_SP_CLIENT_SECRET || "",
    requestTimeoutMs: integer("TSS_INTAKE_BRIDGE_REQUEST_TIMEOUT_MS", 15_000),
    maxRequestBytes: integer("TSS_INTAKE_BRIDGE_MAX_REQUEST_BYTES", 25 * 1024 * 1024),
  };
}

export function validateBridgeConfig(config) {
  const missing = [];
  if (!config.apiKey) missing.push("TSS_INTAKE_API_KEY");
  if (!config.storage) missing.push("TSS_INTAKE_STORAGE");
  if (!config.sourceType) missing.push("TSS_INTAKE_SOURCE_TYPE");
  if (config.sourceType && !["Email", "Chat", "Hotline", "Manual", "Telegram"].includes(config.sourceType)) {
    missing.push("TSS_INTAKE_SOURCE_TYPE không hợp lệ");
  }
  if (config.storage === "sharepoint") {
    if (!config.siteUrl) missing.push("TSS_TARGET_SITE_URL");
    if (!config.listTitle) missing.push("TSS_INTAKE_REQUESTS_LIST_TITLE");
    if (!config.tenantId) missing.push("TSS_SP_TENANT_ID");
    if (!config.clientId) missing.push("TSS_SP_CLIENT_ID");
    if (!config.clientSecret) missing.push("TSS_SP_CLIENT_SECRET");
  } else if (config.storage === "file") {
    if (!config.dataFile) missing.push("TSS_INTAKE_DATA_FILE");
    if (!config.catalogSnapshotFile) missing.push("TSS_CATALOG_SNAPSHOT_FILE");
    if (!config.catalogSyncOrigin) missing.push("TSS_CATALOG_SYNC_ORIGIN");
  } else if (config.storage !== "memory") {
    missing.push("TSS_INTAKE_STORAGE phải là sharepoint, file hoặc memory");
  }
  return missing;
}
