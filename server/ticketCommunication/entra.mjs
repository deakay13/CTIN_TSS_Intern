import { createRemoteJWKSet, jwtVerify } from 'jose';
import { GatewayError } from './contract.mjs';
import { boundedRequest } from './http-client.mjs';

export function createAuthenticator(config, { jwks, currentDate } = {}) {
  const keys = jwks ?? createRemoteJWKSet(new URL(config.jwksUrl), { timeoutDuration: 5000, cooldownDuration: 30000 });
  return async authorization => {
    try {
      if (typeof authorization !== 'string' || !/^Bearer [^\s]+$/i.test(authorization) || authorization.length > 16384) throw new Error();
      const token = authorization.slice(7);
      const { payload } = await jwtVerify(token, keys, {
        algorithms: ['RS256'], audience: config.audience, issuer: config.issuer,
        requiredClaims: ['exp', 'iat', 'nbf', 'oid', 'tid', 'scp'], clockTolerance: 5,
        ...(currentDate ? { currentDate } : {}),
      });
      if (payload.tid !== config.tenantId || payload.ver !== '2.0' || payload.idtyp === 'app' ||
          typeof payload.oid !== 'string' || !/^[0-9a-f-]{36}$/i.test(payload.oid) ||
          typeof payload.scp !== 'string' || !payload.scp.split(' ').includes(config.scope)) throw new Error();
      return { token, objectId: payload.oid };
    } catch {
      throw new GatewayError(401, 'TKT_COMM_PERMISSION_DENIED');
    }
  };
}
export async function exchangeOnBehalfOf(config, userToken, { fetchImpl = fetch, signal } = {}) {
  const response = await boundedRequest(config.tokenUrl, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret,
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', requested_token_use: 'on_behalf_of',
      assertion: userToken, scope: `${new URL(config.siteUrl).origin}/.default`,
    }).toString(),
  }, { fetchImpl, signal, timeoutMs: config.httpTimeoutMs, maxBytes: 65536 });
  if (response.status !== 200) throw new GatewayError(403, 'TKT_COMM_PERMISSION_DENIED');
  const body = JSON.parse(response.text);
  if (typeof body.access_token !== 'string' || !body.access_token || body.token_type?.toLowerCase() !== 'bearer') {
    throw new GatewayError(403, 'TKT_COMM_PERMISSION_DENIED');
  }
  return body.access_token;
}
