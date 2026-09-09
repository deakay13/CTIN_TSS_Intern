import { createAuthenticator, exchangeOnBehalfOf } from './entra.mjs';
import { GatewayError, isCommand, result } from './contract.mjs';
import { authorizeTicket } from './permissions.mjs';
import { SharePointReader, positiveId, quoted } from './sharepoint.mjs';
import { forwardToFlow } from './flow-client.mjs';

export async function checkStoredContext(sp, command) {
  const rows = await sp.rows('TSS_TicketCommunicationMessages', ['Id', 'MessageKey', 'IdempotencyKey', 'CorrelationId', 'Direction', 'ThreadId/Id', 'ThreadId/ThreadKey', 'TicketId/Id'],
    { expand: ['ThreadId', 'TicketId'], filter: `MessageKey eq ${quoted(command.messageKey)}`, top: 2 });
  const message = rows[0];
  if (rows.length !== 1 || message.MessageKey !== command.messageKey || message.IdempotencyKey !== command.idempotencyKey ||
      message.CorrelationId !== command.correlationId || message.ThreadId?.ThreadKey !== command.threadKey || message.Direction !== 'Outbound') {
    throw new GatewayError(409, 'TKT_COMM_CONCURRENCY_CONFLICT');
  }
  const thread = await sp.item('TSS_TicketCommunicationThreads', positiveId(message.ThreadId?.Id),
    ['Id', 'ThreadKey', 'Audience', 'TicketId/Id', 'MailboxProfileId/Id'], ['TicketId', 'MailboxProfileId']);
  if (!thread || thread.ThreadKey !== command.threadKey || thread.Audience !== command.audience ||
      thread.TicketId?.Id !== message.TicketId?.Id || (thread.MailboxProfileId?.Id || 0) !== (command.senderProfileId || 0)) {
    throw new GatewayError(409, 'TKT_COMM_CONCURRENCY_CONFLICT');
  }
  return positiveId(message.TicketId?.Id);
}

export function createDispatcher(config, { fetchImpl = fetch, jwks, currentDate } = {}) {
  const authenticate = createAuthenticator(config, { jwks, currentDate });
  return async (command, authorization, signal) => {
    if (!isCommand(command)) return { status: 400, body: { error: 'Invalid command.' } };
    try {
      const user = await authenticate(authorization);
      const token = await exchangeOnBehalfOf(config, user.token, { fetchImpl, signal });
      const sp = new SharePointReader(config, token, { fetchImpl, signal });
      // Identity comes from the delegated SharePoint session, never from a command field or a display-name claim.
      const currentUser = await sp.get('_api/web/currentuser?$select=Email');
      const email = typeof currentUser?.Email === 'string' ? currentUser.Email.trim().toLowerCase() : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new GatewayError(403, 'TKT_COMM_PERMISSION_DENIED');
      const ticketId = await checkStoredContext(sp, command);
      await authorizeTicket(sp, email, ticketId, command);
      return await forwardToFlow(config, command, { fetchImpl, signal });
    } catch (error) {
      const known = error instanceof GatewayError;
      return { status: known ? error.status : 503, body: result(command, 'Failed', known ? error.safeCode : 'TKT_COMM_PERMISSION_DENIED') };
    }
  };
}
