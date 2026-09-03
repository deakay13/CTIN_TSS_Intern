import type {
  ICreateCommunicationThreadRecord,
  ITicketCommunicationThread,
} from "../contracts/TicketCommunicationContracts";
import { TicketCommunicationError } from "../contracts/TicketCommunicationContracts";

export class CommunicationThreadPolicy {
  public assertCreate(input: ICreateCommunicationThreadRecord, existing: readonly ITicketCommunicationThread[]): void {
    if (input.audience === "Customer") {
      if (input.vendorId || input.mailboxProfileId || input.rmaCaseId) this.mixed();
      if (existing.some((thread) => thread.audience === "Customer")) {
        throw new TicketCommunicationError("TKT_COMM_DUPLICATE_OPERATION", "Phiếu đã có luồng trao đổi Khách hàng.");
      }
      return;
    }
    if (!input.vendorId || !input.mailboxProfileId) {
      throw new TicketCommunicationError("TKT_COMM_PROFILE_NOT_FOUND", "Luồng Hãng cần Vendor và cấu hình mailbox.");
    }
    if (input.rmaCaseId && existing.some((thread) => thread.audience === "Vendor" && thread.rmaCaseId === input.rmaCaseId)) {
      throw new TicketCommunicationError("TKT_COMM_DUPLICATE_OPERATION", "RMA đã được liên kết với một luồng Hãng.");
    }
  }

  public assertCanSend(thread: ITicketCommunicationThread): void {
    if (thread.status === "Closed") {
      throw new TicketCommunicationError("TKT_COMM_THREAD_NOT_FOUND", "Luồng trao đổi đã đóng.");
    }
  }

  public assertRmaLink(thread: ITicketCommunicationThread, ticketId: number, rmaCaseId: number): void {
    if (thread.audience !== "Vendor" || thread.ticketId !== ticketId || (thread.rmaCaseId && thread.rmaCaseId !== rmaCaseId)) {
      throw new TicketCommunicationError("TKT_COMM_RMA_MISMATCH", "RMA không khớp với luồng Hãng của phiếu.");
    }
  }

  private mixed(): never {
    throw new TicketCommunicationError("TKT_COMM_AUDIENCE_MIXED", "Luồng Khách hàng không được chứa Vendor, mailbox profile hoặc RMA.");
  }
}
