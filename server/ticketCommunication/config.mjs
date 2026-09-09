export const SITE_URL = 'https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function required(env, key) {
  if (typeof env[key] !== 'string' || !env[key].trim()) throw new Error(`Missing deployment setting ${key}`);
  return env[key].trim();
}
export function loadConfig(env = process.env) {
  const tenantId = required(env, 'TKT_COMM_TENANT_ID');
  const clientId = required(env, 'TKT_COMM_CLIENT_ID');
  if (!uuid.test(tenantId) || !uuid.test(clientId)) throw new Error('Tenant/client IDs must be GUIDs.');
  const audience = required(env, 'TKT_COMM_AUDIENCE');
  const scope = required(env, 'TKT_COMM_SCOPE');
  if (/\s/.test(scope)) throw new Error('TKT_COMM_SCOPE must be one delegated scope name.');
  const clientSecret = required(env, 'TKT_COMM_CLIENT_SECRET');
  const flowUrl = new URL(required(env, 'TKT_COMM_FLOW_URL'));
  if (flowUrl.protocol !== 'https:' || flowUrl.username || flowUrl.password || flowUrl.hash || flowUrl.port) {
    throw new Error('Flow URL must be an HTTPS capability URL without credentials, fragment or custom port.');
  }
  if (!/(?:^|\.)(?:logic\.azure\.com|api\.powerplatform\.com)$/.test(flowUrl.hostname)) {
    throw new Error('Flow URL must use a Microsoft Power Automate endpoint.');
  }
  const origins = required(env, 'TKT_COMM_ALLOWED_ORIGINS').split(',').map(x => x.trim());
  for (const origin of origins) {
    const url = new URL(origin);
    if (url.protocol !== 'https:' || url.origin !== origin || url.username || url.password) {
      throw new Error('CORS origins must be exact HTTPS origins.');
    }
  }
  const port = Number(env.TKT_COMM_PORT ?? 8788);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid gateway port.');
  return Object.freeze({ tenantId: tenantId.toLowerCase(), clientId, audience, scope, clientSecret,
    issuer: `https://login.microsoftonline.com/${tenantId.toLowerCase()}/v2.0`,
    jwksUrl: `https://login.microsoftonline.com/${tenantId.toLowerCase()}/discovery/v2.0/keys`,
    tokenUrl: `https://login.microsoftonline.com/${tenantId.toLowerCase()}/oauth2/v2.0/token`,
    siteUrl: SITE_URL, flowUrl: flowUrl.href, origins: Object.freeze(origins), port,
    httpTimeoutMs: 10000, flowTimeoutMs: 55000, requestTimeoutMs: 90000,
  });
}
