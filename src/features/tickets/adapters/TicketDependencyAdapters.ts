import type {
  IIntakeTicketSourceGateway,
  ITicketAccessGateway,
  ITicketWorkflowFormGateway,
  ITicketDynamicFormContext,
  ITicketDynamicFormSubmission,
  ITicketMasterDataGateway,
  ITicketNotificationGateway,
  ITicketRoutingGateway,
  ITicketSlaGateway,
  ITicketCatalogGateway,
} from "../contracts/ITicketDependencyGateways";
import type { ITicketActor, ITicketReadModel } from "../contracts/ITicketContracts";

export class DependencyNotConfiguredError extends Error {
  public readonly code = "NotConfigured";

  public constructor(dependency: string) {
    super(`${dependency} adapter is not configured.`);
    this.name = "DependencyNotConfiguredError";
  }
}

export class NotConfiguredClosureFormGateway implements ITicketWorkflowFormGateway {
  public async resolveForAction(_context: ITicketDynamicFormContext): Promise<never> {
    throw new DependencyNotConfiguredError("FRM");
  }

  public async validateAndStore(_input: ITicketDynamicFormSubmission): Promise<never> {
    throw new DependencyNotConfiguredError("FRM");
  }

  public async validate(_ticketId: number, _responseId: number, _context: import("../contracts/ITicketDependencyGateways").ITicketDynamicFormContext): Promise<{ valid: boolean; responseId?: number }> {
    throw new DependencyNotConfiguredError("FRM");
  }
}

export class NotConfiguredIntakeGateway implements IIntakeTicketSourceGateway {
  public async isConfirmed(_sourceId: string): Promise<boolean> {
    throw new DependencyNotConfiguredError("INT");
  }
}

export interface ITicketDependencyAdapters {
  readonly access: ITicketAccessGateway;
  readonly masterData: ITicketMasterDataGateway;
  readonly routing: ITicketRoutingGateway;
  readonly sla: ITicketSlaGateway;
  readonly closureForm: ITicketWorkflowFormGateway;
  readonly intake: IIntakeTicketSourceGateway;
  readonly notification: ITicketNotificationGateway;
  readonly catalog: ITicketCatalogGateway;
}

export interface ITicketDependencyOverrides {
  readonly access?: ITicketAccessGateway;
  readonly masterData?: ITicketMasterDataGateway;
  readonly routing?: ITicketRoutingGateway;
  readonly sla?: ITicketSlaGateway;
  readonly closureForm?: ITicketWorkflowFormGateway;
  readonly intake?: IIntakeTicketSourceGateway;
  readonly notification?: ITicketNotificationGateway;
  readonly catalog?: ITicketCatalogGateway;
}

/**
 * Composition boundary for TKT dependencies. Replace only these fields when
 * ADM/MDM/SLA/FRM/INT/Notification/Catalog adapters are merged.
 */
export function createTicketDependencyAdapters(overrides: ITicketDependencyOverrides): ITicketDependencyAdapters {
  const required: Array<keyof ITicketDependencyOverrides> = [
    "access", "masterData", "routing", "sla", "closureForm", "intake", "notification", "catalog",
  ];
  const missing = required.filter((key) => !overrides[key]);
  if (missing.length) throw new DependencyNotConfiguredError(missing.join(", "));
  return {
    access: overrides.access as ITicketAccessGateway,
    masterData: overrides.masterData as ITicketMasterDataGateway,
    routing: overrides.routing as ITicketRoutingGateway,
    sla: overrides.sla as ITicketSlaGateway,
    closureForm: overrides.closureForm as ITicketWorkflowFormGateway,
    intake: overrides.intake as IIntakeTicketSourceGateway,
    notification: overrides.notification as ITicketNotificationGateway,
    catalog: overrides.catalog as ITicketCatalogGateway,
  };
}

export function createTicketActor(userId: string, email: string, roles: readonly string[] = []): ITicketActor {
  return { userId, email, roles };
}

export type TicketDependencyGateway =
  | ITicketAccessGateway
  | ITicketMasterDataGateway
  | ITicketRoutingGateway
  | ITicketSlaGateway
  | ITicketWorkflowFormGateway
  | IIntakeTicketSourceGateway
  | ITicketNotificationGateway
  | ITicketCatalogGateway;

export type TicketDependencyContext = {
  readonly ticket?: ITicketReadModel;
};

