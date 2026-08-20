import type { ITicketRoutingContext } from "../../contracts/ITicketDependencyGateways";

export interface ITicketRoutingContextInput {
  readonly customerKey?: string;
  readonly projectKey?: string;
  readonly region?: string;
  readonly slaKey?: string;
  readonly severity?: string;
}

/**
 * Keeps every TKT entry point aligned with the ADM routing contract.
 * Values originate from Ticket snapshots or the Customer master catalog;
 * callers must not add transient UI-only routing criteria here.
 */
export function buildTicketRoutingContext(input: ITicketRoutingContextInput): ITicketRoutingContext {
  return {
    customerKey: normalize(input.customerKey),
    projectKey: normalize(input.projectKey),
    region: normalize(input.region),
    slaKey: normalize(input.slaKey),
    severity: normalize(input.severity),
  };
}

function normalize(value: string | undefined): string | undefined {
  const normalized = value?.trim();
  return normalized || undefined;
}
