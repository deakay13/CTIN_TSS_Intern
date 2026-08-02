import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_EMPLOYEES_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TEAM_MEMBERS_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type {
  FrmPermission,
  IFrmAuthorizationPort,
} from "../../contracts/IFrmAuthorizationPort";
import { equalsText } from "../../repositories/queries/frmQueries";

type SharePointItem = Record<string, unknown>;

const MANAGEMENT_ROLES = ["OperationsManager"];
const VIEW_ROLES = ["OperationsManager", "RegionalLead"];
const RUNTIME_ROLES = [
  "OperationsManager",
  "RegionalLead",
  "L1",
  "L2",
  "L3",
];

/** SharePoint-backed adapter that reads the active user's FRM role membership. */
export default class SharePointFrmAuthorizationPort
extends ListRepository
implements IFrmAuthorizationPort {
  private active = false;
  private roles: readonly string[] = [];

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async load(email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      this.active = false;
      this.roles = [];
      return;
    }
    const employeeResult = await this.getItems<SharePointItem>(
      ENV_TSS_EMPLOYEES_LIST_TITLE,
      {
        select: ["Id", "Email", "IsTssActive"],
        filter: equalsText("Email", normalizedEmail),
        top: 1,
      },
    );
    const employee = employeeResult.items[0];
    this.active = employee?.IsTssActive === true;
    if (!this.active) {
      this.roles = [];
      return;
    }
    const memberships = await this.getAllItems<SharePointItem>(
      ENV_TSS_TEAM_MEMBERS_LIST_TITLE,
      {
        select: ["MemberRole", "EmployeeId/EMail"],
        expand: ["EmployeeId"],
        filter: equalsText("EmployeeId/EMail", normalizedEmail),
        top: 500,
      },
    );
    this.roles = memberships.reduce<string[]>((result, item) => {
      const value = item.MemberRole;
      const roles = Array.isArray(value)
        ? value
        : typeof value === "object" && value !== null &&
          Array.isArray((value as { results?: unknown }).results)
          ? (value as { results: string[] }).results
          : typeof value === "string"
            ? [value]
            : [];
      roles.forEach((role) => {
        if (result.indexOf(role) < 0) result.push(role);
      });
      return result;
    }, []);
  }

  public can(permission: FrmPermission): boolean {
    if (!this.active) return false;
    if (permission === "UseRuntimeForms") {
      return this.hasAnyRole(RUNTIME_ROLES);
    }
    if (permission === "ViewTemplates") {
      return this.hasAnyRole(VIEW_ROLES);
    }
    return this.hasAnyRole(MANAGEMENT_ROLES);
  }

  private hasAnyRole(allowed: readonly string[]): boolean {
    return this.roles.some((role) => allowed.indexOf(role) >= 0);
  }
}
