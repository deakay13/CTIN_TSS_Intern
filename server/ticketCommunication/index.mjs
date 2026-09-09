import { loadConfig } from './config.mjs';
import { createDispatcher } from './dispatcher.mjs';
import { createGatewayServer } from './http-server.mjs';

const config = loadConfig();
const server = createGatewayServer(config, createDispatcher(config));
// A deployment reverse proxy must provide HTTPS. Development binds only locally.
server.listen(config.port, '127.0.0.1', () => console.log(`TSS communication gateway listening on port ${config.port}`));
