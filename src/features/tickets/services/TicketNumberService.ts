import type { ITicketNumberRepository } from "../models/ITicketNumberRepository";
import type { ITicketNumberCounterRepository } from "../models/ITicketNumberCounterRepository";

const DEFAULT_MAX_ATTEMPTS = 100;
const DEFAULT_COUNTER_MAX_ATTEMPTS = 5;
export const TICKET_CODE_PREFIX = "TSS";
export const TICKET_CODE_PATTERN = /^TSS-\d{6}-\d{4}$/;

export interface IAllocateTicketNumberInput {
  prefix: string;
  occurredAt: Date;
  initialSequence: number;
  maxAttempts?: number;
}

export default class TicketNumberService {
  public constructor(
    private readonly repository: ITicketNumberRepository,
    private readonly counter?: ITicketNumberCounterRepository,
  ) {}

  public async allocate(input: IAllocateTicketNumberInput): Promise<string> {
    if (input.prefix.trim().toUpperCase() !== TICKET_CODE_PREFIX) throw new Error("Ticket code prefix must be TSS.");
    if (input.initialSequence < 1) throw new Error("Ticket number sequence must be positive.");

    return this.counter
      ? this.allocateFromCounter(input, this.counter)
      : this.allocateBySequentialScan(input);
  }

  /**
   * Preferred path: a per-month counter (incremented with optimistic
   * concurrency on the SharePoint side) hands out the next sequence directly,
   * so this needs one round-trip regardless of how many tickets already exist
   * this month. `exists()` is kept as a defense-in-depth check only, in case
   * the counter and the Ticket list ever drift (e.g. manual data fixes).
   */
  private async allocateFromCounter(
    input: IAllocateTicketNumberInput,
    counter: ITicketNumberCounterRepository,
  ): Promise<string> {
    const counterKey = this.counterKey(input.prefix, input.occurredAt);
    const maxAttempts = input.maxAttempts || DEFAULT_COUNTER_MAX_ATTEMPTS;
    let fastForwarded = false;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const sequence = await counter.incrementAndGet(counterKey);
      const ticketNumber = this.format(input.prefix, input.occurredAt, sequence);
      if (!TICKET_CODE_PATTERN.test(ticketNumber)) throw new Error("Generated Ticket code does not match TSS-YYYYMM-XXXX.");
      if (!(await this.repository.exists(ticketNumber))) return ticketNumber;
      // The counter is behind reality (e.g. legacy Tickets from before the
      // counter existed, or it kept incrementing during earlier failed
      // attempts). Jump straight to the real max once instead of retrying
      // one number at a time — cheap, and avoids exhausting maxAttempts on
      // a month with many pre-existing Tickets.
      if (!fastForwarded && this.repository.findLatestSequence && counter.advanceTo) {
        fastForwarded = true;
        const latest = await this.repository.findLatestSequence(counterKey);
        if (latest > sequence) await counter.advanceTo(counterKey, latest);
      }
    }
    throw new Error(`Unable to allocate a unique ticket number via counter "${counterKey}".`);
  }

  /** Legacy fallback used only when no counter is configured (mocks/tests). */
  private async allocateBySequentialScan(input: IAllocateTicketNumberInput): Promise<string> {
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

  private counterKey(prefix: string, occurredAt: Date): string {
    const datePart = [occurredAt.getUTCFullYear(), this.pad(occurredAt.getUTCMonth() + 1, 2)].join("");
    return `${prefix}-${datePart}`;
  }

  private format(prefix: string, occurredAt: Date, sequence: number): string {
    const datePart = [occurredAt.getUTCFullYear(), this.pad(occurredAt.getUTCMonth() + 1, 2)].join("");
    return `${TICKET_CODE_PREFIX}-${datePart}-${this.pad(sequence, 4)}`;
  }

  private pad(value: number, length: number): string {
    return value.toString().padStart(length, "0");
  }
}
