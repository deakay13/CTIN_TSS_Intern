export interface ITicketNumberRepository {
  exists(ticketNumber: string): Promise<boolean>;
}
