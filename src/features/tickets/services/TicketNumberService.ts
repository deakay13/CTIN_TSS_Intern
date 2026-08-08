import type { ITicketNumberRepository } from "../models/ITicketNumberRepository";

const DEFAULT_MAX_ATTEMPTS = 100;
export const TICKET_CODE_PREFIX = "TSS";
export const TICKET_CODE_PATTERN = /^TSS-\d{6}-\d{4}$/;

export interface IAllocateTicketNumberInput {
  prefix: string;
  occurredAt: Date;
  initialSequence: number;
  maxAttempts?: number;
}

export default class TicketNumberService {
  public constructor(private readonly repository: ITicketNumberRepository) {}

  public async allocate(input: IAllocateTicketNumberInput): Promise<string> {
    if (input.prefix.trim().toUpperCase() !== TICKET_CODE_PREFIX) throw new Error("Ticket code prefix must be TSS.");
    if (input.initialSequence < 1) throw new Error("Ticket number sequence must be positive.");
    const maxAttempts = input.maxAttempts || DEFAULT_MAX_ATTEMPTS;

    for (let offset = 0; offset < maxAttempts; offset += 1) {
      const ticketNumber = this.format(
        input.prefix,
        input.occurredAt,
        input.initialSequence + offset,
      );
      if (!TICKET_CODE_PATTERN.test(ticketNumber)) throw new Error("Generated Ticket code does not match TSS-YYYYMM-XXXX.");
      if (!(await this.repository.exists(ticketNumber))) return ticketNumber;
    }

    throw new Error("Unable to allocate a unique ticket number.");
  }

  private format(prefix: string, occurredAt: Date, sequence: number): string {
    const datePart = [occurredAt.getUTCFullYear(), this.pad(occurredAt.getUTCMonth() + 1, 2)].join("");
    return `${TICKET_CODE_PREFIX}-${datePart}-${this.pad(sequence, 4)}`;
  }

  private pad(value: number, length: number): string {
    return value.toString().padStart(length, "0");
  }
}
