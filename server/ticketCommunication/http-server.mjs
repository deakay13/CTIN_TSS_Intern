import { createServer } from 'node:http';

export function createGatewayServer(config, dispatch) {
  return createServer({ maxHeaderSize: 24576, requestTimeout: 15000, headersTimeout: 10000 }, async (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const reply = (status, body) => { if (!res.destroyed && !res.writableEnded) { res.statusCode = status; res.end(JSON.stringify(body)); } };
    const origin = req.headers.origin;
    if (origin && !config.origins.includes(origin)) return reply(403, { error: 'Origin denied.' });
    if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
    if (req.url !== '/api/ticket-communication/outbound') return reply(404, { error: 'Not found.' });
    if (req.method === 'OPTIONS') {
      const requested = (req.headers['access-control-request-headers'] || '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean);
      if (!origin || req.headers['access-control-request-method'] !== 'POST' || requested.some(x => !['authorization', 'content-type', 'accept'].includes(x))) {
        return reply(403, { error: 'Preflight denied.' });
      }
      res.setHeader('Access-Control-Allow-Methods', 'POST');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept');
      res.statusCode = 204; return res.end();
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST, OPTIONS'); return reply(405, { error: 'Method denied.' }); }
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '') || req.headers['content-encoding']) {
      return reply(415, { error: 'JSON required.' });
    }
    const limit = 8192;
    if (Number(req.headers['content-length']) > limit) return reply(413, { error: 'Request too large.' });
    const abort = new AbortController();
    req.on('aborted', () => abort.abort());
    res.on('close', () => { if (!res.writableEnded) abort.abort(); });
    req.setTimeout(15000, () => { abort.abort(); reply(408, { error: 'Request timed out.' }); });
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > limit) return reply(413, { error: 'Request too large.' });
        chunks.push(chunk);
      }
      req.setTimeout(0);
      let command;
      try { command = JSON.parse(Buffer.concat(chunks, size).toString('utf8')); }
      catch { return reply(400, { error: 'Invalid JSON.' }); }
      const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(config.requestTimeoutMs)]);
      const response = await dispatch(command, req.headers.authorization, signal);
      reply(response.status, response.body);
    } catch {
      reply(400, { error: 'Request interrupted.' });
    }
  });
}
