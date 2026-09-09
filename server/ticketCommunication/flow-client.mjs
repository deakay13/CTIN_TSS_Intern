import { isResult, result } from './contract.mjs';
import { boundedRequest } from './http-client.mjs';

export async function forwardToFlow(config, command, { fetchImpl = fetch, signal } = {}) {
  const uncertain = () => ({ status: 504, body: result(command, 'Accepted', 'TKT_COMM_DELIVERY_UNCERTAIN') });
  try {
    const response = await boundedRequest(config.flowUrl, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(command),
    }, { fetchImpl, signal, timeoutMs: config.flowTimeoutMs, maxBytes: 16384 });
    if ([401, 403, 409].includes(response.status)) {
      return { status: response.status, body: result(command, 'Failed', response.status === 409 ? 'TKT_COMM_CONCURRENCY_CONFLICT' : 'TKT_COMM_PERMISSION_DENIED') };
    }
    if (response.status === 408 || response.status === 504 || response.status >= 500 && response.status !== 501) return uncertain();
    let body;
    try { body = JSON.parse(response.text); } catch { return uncertain(); }
    if (!isResult(body, command)) return uncertain();
    if (response.status >= 200 && response.status < 300 || [400, 422, 501].includes(response.status) && body.outcome === 'Failed') {
      return { status: response.status, body };
    }
    return uncertain();
  } catch { return uncertain(); }
}
