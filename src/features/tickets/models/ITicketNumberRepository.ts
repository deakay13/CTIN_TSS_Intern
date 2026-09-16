export interface ITicketNumberRepository {
  exists(ticketNumber: string): Promise<boolean>;
  /**
   * Highest existing sequence number among Ticket codes starting with
   * `${prefix}-` (e.g. prefix "TSS-202609" matches "TSS-202609-0007" -> 7),
   * or 0 when none exist. Optional: used only to seed a per-month counter
   * the first time it is created, so a month that already has Tickets from
   * before the counter existed doesn't collide with them.
   */
  findLatestSequence?(prefix: string): Promise<number>;
}
