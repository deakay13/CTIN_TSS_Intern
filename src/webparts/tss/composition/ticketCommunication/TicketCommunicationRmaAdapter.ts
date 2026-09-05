import type { IRmaRuntime } from "@features/rma";
import { RMA_PERMISSION_ACTION_CODES } from "@features/rma/domain/RmaPermissions";
import type { IRmaCommunicationLinkPort } from "@features/ticketCommunication/contracts/TicketCommunicationPorts";

export class TicketCommunicationRmaAdapter implements IRmaCommunicationLinkPort {
  public constructor(private readonly runtime: IRmaRuntime) {}

  public async validateLink(input: { readonly rmaCaseId: number; readonly ticketId: number; readonly actorEmail: string }): Promise<boolean> {
    const rmaCase = await this.runtime.cases.getById(input.rmaCaseId);
    if (!rmaCase || rmaCase.ticketId !== input.ticketId) return false;
    const ticket = await this.runtime.tickets.getById(input.ticketId);
    return this.runtime.authorization.evaluate(input.actorEmail.trim().toLowerCase(), RMA_PERMISSION_ACTION_CODES.read, {
      ticketId: input.ticketId,
      customerId: rmaCase.customerId,
      projectId: rmaCase.projectId,
      ownerId: rmaCase.ownerId,
      assignedTeamKey: ticket?.assignedTeamKey,
      regionKey: ticket?.regionKey,
    });
  }
}
