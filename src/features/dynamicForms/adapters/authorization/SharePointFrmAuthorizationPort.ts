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

const SYSTEM_ADMIN_ROLE = "systemadmin";
const MANAGEMENT_ROLES = [SYSTEM_ADMIN_ROLE, "operationsmanager"];
const VIEW_ROLES = [SYSTEM_ADMIN_ROLE, "operationsmanager", "regionallead"];
const RUNTIME_ROLES = [
  SYSTEM_ADMIN_ROLE,
  "operationsmanager",
  "regionallead",
  "l1",
  "l2",
  "l3",
];

const extractRoles = (value: unknown): string[] => {
  const values = Array.isArray(value)
    ? value
    : typeof value === "object" && value !== null &&
      Array.isArray((value as { results?: unknown }).results)
      ? (value as { results: unknown[] }).results
      : [value];

  return values.reduce<string[]>((result, item) => {
    if (typeof item !== "string") return result;
    const role = item.trim().toLowerCase();
    if (role && result.indexOf(role) < 0) result.push(role);
    return result;
  }, []);
};

const mergeRoles = (...roleGroups: readonly string[][]): string[] => {
  const result: string[] = [];
  roleGroups.forEach((roles) => {
    roles.forEach((role) => {
      if (result.indexOf(role) < 0) result.push(role);
    });
  });
  return result;
};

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
        select: ["Id", "Email", "IsTssActive", "TssRole"],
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
    const employeeRoles = extractRoles(employee.TssRole);
    this.roles = employeeRoles;

    // SystemAdmin is an application role stored on TSS_Employees. It must not
    // depend on a TSS_TeamMembers row, whose MemberRole is team membership.
    if (employeeRoles.indexOf(SYSTEM_ADMIN_ROLE) >= 0) return;

    const memberships = await this.getAllItems<SharePointItem>(
      ENV_TSS_TEAM_MEMBERS_LIST_TITLE,
      {
        select: ["MemberRole", "EmployeeId/EMail"],
        expand: ["EmployeeId"],
        filter: equalsText("EmployeeId/EMail", normalizedEmail),
        top: 500,
      },
    );
    const teamRoles = memberships.reduce<string[]>((result, item) => {
      return mergeRoles(result, extractRoles(item.MemberRole));
    }, []);
    this.roles = mergeRoles(employeeRoles, teamRoles);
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
    return this.roles.some((role) => allowed.indexOf(role.trim().toLowerCase()) >= 0);
  }
}
