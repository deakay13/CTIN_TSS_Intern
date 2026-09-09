import { GatewayError } from './contract.mjs';
import { boundedRequest } from './http-client.mjs';

export const quoted = value => `'${String(value).replace(/'/g, "''")}'`;
export function positiveId(value) {
  if (!Number.isSafeInteger(value) || value <= 0) throw new GatewayError(409, 'TKT_COMM_CONCURRENCY_CONFLICT');
  return value;
}
export class SharePointReader {
  constructor(config, token, { fetchImpl = fetch, signal } = {}) {
    this.config = config;
    this.token = token;
    this.fetchImpl = fetchImpl;
    this.signal = signal;
    this.requestCount = 0;
  }
  async get(path) {
    const base = new URL(this.config.siteUrl + '/');
    const url = new URL(path, base);
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname + '_api/') || url.username || url.password || url.hash) {
      throw new GatewayError(503, 'TKT_COMM_PERMISSION_DENIED');
    }
    if (++this.requestCount > 80) throw new GatewayError(503, 'TKT_COMM_PERMISSION_DENIED');
    const response = await boundedRequest(url.href, {
      method: 'GET', headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/json;odata=verbose' },
    }, { fetchImpl: this.fetchImpl, signal: this.signal, timeoutMs: this.config.httpTimeoutMs });
    if (response.status === 404) return undefined;
    if (response.status !== 200) throw new GatewayError(response.status === 401 || response.status === 403 ? 403 : 503, 'TKT_COMM_PERMISSION_DENIED');
    const body = JSON.parse(response.text);
    if (!body || !Object.hasOwn(body, 'd')) throw new GatewayError(503, 'TKT_COMM_PERMISSION_DENIED');
    return body.d;
  }
  query(list, select, { expand = [], filter, top = 200 } = {}) {
    if (!Number.isInteger(top) || top < 1 || top >= 5000) throw new Error('Invalid SharePoint page size.');
    const params = new URLSearchParams({ '$select': select.join(','), '$top': String(top) });
    if (expand.length) params.set('$expand', expand.join(','));
    if (filter) params.set('$filter', filter);
    return `_api/web/lists/getbytitle(${quoted(list)})/items?${params}`;
  }
  async rows(list, select, options = {}) {
    const data = await this.get(this.query(list, select, options));
    if (!Array.isArray(data?.results)) throw new GatewayError(503, 'TKT_COMM_PERMISSION_DENIED');
    // top=2 is deliberate for uniqueness checks. Do not conceal a third result.
    return data.results;
  }
  async all(list, select, options = {}) {
    let next = this.query(list, select, { ...options, top: 500 });
    const visited = new Set();
    const result = [];
    while (next) {
      if (visited.has(next) || visited.size >= 20) throw new GatewayError(503, 'TKT_COMM_PERMISSION_DENIED');
      visited.add(next);
      const data = await this.get(next);
      if (!Array.isArray(data?.results)) throw new GatewayError(503, 'TKT_COMM_PERMISSION_DENIED');
      result.push(...data.results);
      if (result.length > 10000) throw new GatewayError(503, 'TKT_COMM_PERMISSION_DENIED');
      next = data.__next;
      if (next !== undefined && typeof next !== 'string') throw new GatewayError(503, 'TKT_COMM_PERMISSION_DENIED');
    }
    return result;
  }
  async item(list, id, select, expand = []) {
    const params = new URLSearchParams({ '$select': select.join(',') });
    if (expand.length) params.set('$expand', expand.join(','));
    return this.get(`_api/web/lists/getbytitle(${quoted(list)})/items(${positiveId(id)})?${params}`);
  }
}
