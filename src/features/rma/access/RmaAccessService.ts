import {
  RMA_PERMISSION_ACTION_CODES,
  type RmaPermissionActionCode,
} from "../domain/RmaPermissions";

export interface IRmaAccessSnapshot {
  readonly principalEmail: string;
  readonly hasAnyAccess: boolean;
  can(action: RmaPermissionActionCode): boolean;
}

export interface IRmaAccessResolver {
  evaluateSnapshot(
    actorEmail: string,
    actions: readonly RmaPermissionActionCode[],
  ): Promise<Readonly<Record<RmaPermissionActionCode, boolean>>>;
}

export const RMA_PERMISSION_ACTION_CODE_LIST = Object.freeze(
  Object.values(RMA_PERMISSION_ACTION_CODES),
) as readonly RmaPermissionActionCode[];

export class RmaAccessService {
  public constructor(private readonly authorization: IRmaAccessResolver) {}

  public async resolve(actorEmail: string): Promise<IRmaAccessSnapshot> {
    const principalEmail = actorEmail.trim().toLowerCase();
    if (!principalEmail) return this.denied("");
    try {
      const decisions = await this.authorization.evaluateSnapshot(
        principalEmail,
        RMA_PERMISSION_ACTION_CODE_LIST,
      );
      return Object.freeze({
        principalEmail,
        hasAnyAccess: RMA_PERMISSION_ACTION_CODE_LIST.some((action) => decisions[action] === true),
        can: (action: RmaPermissionActionCode): boolean => decisions[action] === true,
      });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      console.warn("[RMA_ACCESS_RESOLUTION_FAILED]", { principalEmail, message });
      return this.denied(principalEmail);
    }
  }

  private denied(principalEmail: string): IRmaAccessSnapshot {
    return Object.freeze({
      principalEmail,
      hasAnyAccess: false,
      can: (_action: RmaPermissionActionCode): boolean => false,
    });
  }
}

