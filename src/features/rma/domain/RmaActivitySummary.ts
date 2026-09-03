interface IRmaActivitySummaryInput {
  readonly code: string;
  readonly eventType: string;
  readonly status?: string;
}

/** Formats the compact RMA activity text stored on the related Ticket. */
export const formatRmaActivitySummary = (input: IRmaActivitySummaryInput): string => {
  const status = input.status?.trim();
  const statusSuffix = status && status !== input.eventType ? ` - ${status}` : "";
  return `[RMA] ${input.code} - ${input.eventType}${statusSuffix}`;
};
