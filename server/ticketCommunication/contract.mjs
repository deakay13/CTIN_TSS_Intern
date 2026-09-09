import { readFileSync } from 'node:fs';

const commandSchema = JSON.parse(readFileSync(new URL('../../docs/integrations/tkt-communication-command.schema.json', import.meta.url)));
const resultSchema = JSON.parse(readFileSync(new URL('../../docs/integrations/tkt-communication-result.schema.json', import.meta.url)));

function object(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function fits(value, schema) {
  if ('const' in schema && value !== schema.const) return false;
  if (schema.enum && !schema.enum.includes(value)) return false;
  if (schema.type === 'string') {
    if (typeof value !== 'string') return false;
    const length = Array.from(value).length;
    if (length < (schema.minLength ?? 0) || length > (schema.maxLength ?? Infinity)) return false;
  }
  if (schema.type === 'integer' && (!Number.isSafeInteger(value) || value < (schema.minimum ?? -Infinity))) return false;
  return true;
}
function recordFits(value, schema) {
  return object(value) && schema.required.every(key => Object.hasOwn(value, key)) &&
    Object.keys(value).every(key => Object.hasOwn(schema.properties, key) && fits(value[key], schema.properties[key]));
}
export function isCommand(value) {
  return recordFits(value, commandSchema) &&
    (value.audience === 'Vendor' ? Object.hasOwn(value, 'senderProfileId') : !Object.hasOwn(value, 'senderProfileId'));
}
export function isResult(value, command) {
  return recordFits(value, resultSchema) && ['Accepted', 'Sent', 'Failed'].includes(value.outcome) &&
    value.idempotencyKey === command.idempotencyKey && value.correlationId === command.correlationId &&
    (!Object.hasOwn(value, 'messageKey') || value.messageKey === command.messageKey);
}
export function result(command, outcome, safeErrorCode) {
  return {
    contractVersion: '1.0', idempotencyKey: command.idempotencyKey,
    messageKey: command.messageKey, correlationId: command.correlationId,
    outcome, deliveryStatus: outcome === 'Sent' ? 'Sent' : outcome === 'Accepted' ? 'Processing' : 'Failed',
    ...(safeErrorCode ? { safeErrorCode } : {}),
  };
}
export class GatewayError extends Error {
  constructor(status, safeCode, uncertain = false) {
    super(safeCode);
    this.status = status;
    this.safeCode = safeCode;
    this.uncertain = uncertain;
  }
}
