import type { IDepartmentSPItem } from "@core/repositories";

import type {
  HrmMembershipType,
  IHrmCenterEmployee,
  IHrmDepartmentMembership,
} from "../models/ISupportOrganization";

interface IHrmPerson {
  EMail?: string;
  Email?: string;
  Title?: string;
}

const MEMBERSHIP_FIELDS: ReadonlyArray<readonly [HrmMembershipType, keyof IDepartmentSPItem]> = [
  ["Manager", "Manager"],
  ["DeputyManager", "DeputyManager"],
  ["Member", "Members"],
  ["Collaborator", "Collaborators"],
];

const getPeople = (value: unknown): readonly IHrmPerson[] => {
  if (!value) return [];
  if (Array.isArray(value)) return value as IHrmPerson[];
  if (typeof value === "object") {
    const candidate = value as { results?: unknown };
    if (Array.isArray(candidate.results)) return candidate.results as IHrmPerson[];
    return [value as IHrmPerson];
  }
  return [];
};

const getEmail = (person: IHrmPerson): string => (person.EMail || person.Email || "").trim().toLowerCase();

/** Converts the HRM department tree into one de-duplicated TTTK employee directory. */
export default class HrmCenterDirectoryService {
  public getCenterEmployees(
    departments: readonly IDepartmentSPItem[],
    centerDepartmentCode: string,
    synchronizedAt: Date,
  ): readonly IHrmCenterEmployee[] {
    const normalizedCode = centerDepartmentCode.trim().toUpperCase();
    console.log('[TSS_HRM_LOG] HrmCenterDirectoryService.getCenterEmployees input:', JSON.stringify({
      centerDepartmentCode,
      normalizedCode,
      totalDepartmentsReceived: departments.length,
      availableDeptCodes: departments.map(d => d.Code)
    }, null, 2));

    const center = departments.find((department) => department.Code?.trim().toUpperCase() === normalizedCode);
    if (!center) {
      console.warn('[TSS_HRM_LOG] Center department code NOT found in departments array:', JSON.stringify({
        targetCode: normalizedCode,
        availableCodes: departments.map(d => ({ Id: d.Id, Code: d.Code, Title: d.Title }))
      }, null, 2));
      throw new Error(`Configured HRM support center '${centerDepartmentCode}' was not found.`);
    }

    const centerTree = this.getDepartmentTree(departments, center.Id);
    console.log('[TSS_HRM_LOG] Resolved centerTree departments:', JSON.stringify(centerTree.map(d => ({
      Id: d.Id,
      Code: d.Code,
      Title: d.Title,
      ParentId: d.ParentDepartment?.Id
    })), null, 2));

    const employees = new Map<string, IHrmCenterEmployee>();
    centerTree.forEach((department) => this.addDepartmentEmployees(employees, department, synchronizedAt));
    const result = Array.from(employees.values()).sort((left, right) => left.displayName.localeCompare(right.displayName));
    console.log('[TSS_HRM_LOG] Final center employees count:', result.length);
    return result;
  }

  private getDepartmentTree(
    departments: readonly IDepartmentSPItem[],
    centerId: number,
  ): readonly IDepartmentSPItem[] {
    const tree: IDepartmentSPItem[] = [];
    const pending = [centerId];
    while (pending.length > 0) {
      const parentId = pending.shift();
      if (parentId === undefined) continue;
      const department = departments.find((item) => item.Id === parentId);
      if (!department) continue;
      tree.push(department);
      departments
        .filter((item) => item.ParentDepartment?.Id === department.Id)
        .forEach((child) => pending.push(child.Id));
    }
    return tree;
  }

  private addDepartmentEmployees(
    employees: Map<string, IHrmCenterEmployee>,
    department: IDepartmentSPItem,
    synchronizedAt: Date,
  ): void {
    const departmentMembership: IHrmDepartmentMembership = {
      id: department.Id,
      code: department.Code,
      name: department.Title,
    };
    MEMBERSHIP_FIELDS.forEach(([membershipType, field]) => {
      getPeople(department[field]).forEach((person) => {
        const email = getEmail(person);
        if (!email) return;
        const existing = employees.get(email);
        if (!existing) {
          employees.set(email, {
            employeeKey: email,
            email,
            displayName: person.Title?.trim() || email,
            departments: [departmentMembership],
            membershipTypes: [membershipType],
            isInTttk: true,
            lastSyncedAt: synchronizedAt,
            syncState: "Synced",
          });
          return;
        }
        employees.set(email, {
          ...existing,
          displayName: existing.displayName === existing.email && person.Title?.trim() ? person.Title.trim() : existing.displayName,
          departments: existing.departments.some((item) => item.id === department.Id)
            ? existing.departments
            : [...existing.departments, departmentMembership],
          membershipTypes: existing.membershipTypes.indexOf(membershipType) >= 0
            ? existing.membershipTypes
            : [...existing.membershipTypes, membershipType],
        });
      });
    });
  }
}
