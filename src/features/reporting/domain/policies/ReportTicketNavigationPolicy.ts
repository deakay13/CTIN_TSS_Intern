export class ReportTicketNavigationPolicy {
  public path(ticketId: number): string | undefined {
    return Number.isInteger(ticketId) && ticketId > 0
      ? `/tickets/${ticketId}`
      : undefined;
  }
}

export default ReportTicketNavigationPolicy;
