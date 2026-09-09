import type {
  ITicketRoutingContext,
  ITicketRoutingTaxonomy,
} from "../../contracts/ITicketDependencyGateways";

export interface ITicketRoutingContextInput {
  readonly customerKey?: string;
  readonly projectKey?: string;
  readonly region?: string;
  readonly slaKey?: string;
  readonly severity?: string;
  readonly domainKey?: string;
  readonly specializationKey?: string;
  readonly technologyKey?: string;
}

/**
 * A project's Region is the most specific routing source.  The Customer
 * Region remains the backward-compatible fallback for legacy projects that
 * do not yet carry a Region value.
 */
export function resolveTicketRoutingRegion(
  projectRegion?: string,
  customerRegion?: string,
): string | undefined {
  return normalize(projectRegion) || normalize(customerRegion);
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
    domainKey: normalize(input.domainKey),
    specializationKey: normalize(input.specializationKey),
    technologyKey: normalize(input.technologyKey),
  };
}

/**
 * Resolves the hidden Domain parent from the selected ADM Specialization.
 * The assignment form exposes only Specialization, but ADM still receives
 * the canonical Domain key so its parent-child validation remains intact.
 */
export function resolveTicketRoutingDomainKey(
  specializationKey: string | undefined,
  taxonomy?: Pick<ITicketRoutingTaxonomy, "specializations">,
): string | undefined {
  const normalizedSpecializationKey = normalize(specializationKey)?.toLocaleLowerCase();
  if (!normalizedSpecializationKey || !taxonomy) return undefined;

  const specialization = taxonomy.specializations.find(
    (item) => item.value.trim().toLocaleLowerCase() === normalizedSpecializationKey,
  );
  return normalize(specialization?.domainValue);
}

function normalize(value: string | undefined): string | undefined {
  const normalized = value?.trim();
  return normalized || undefined;
}
