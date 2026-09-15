export interface IHrmDepartmentReference {
  readonly id: number;
  readonly code: string;
  readonly name: string;
}

export type HrmPrimaryDepartmentResolution =
  | {
      readonly status: 'Resolved';
      readonly department: IHrmDepartmentReference;
    }
  | {
      readonly status: 'Ambiguous';
      readonly department: IHrmDepartmentReference;
      readonly message: string;
    };

interface IHrmPrimaryDepartmentInput {
  readonly center: IHrmDepartmentReference;
  readonly departmentL2: readonly IHrmDepartmentReference[];
  readonly departmentL3: readonly IHrmDepartmentReference[];
}

const uniqueDepartments = (
  departments: readonly IHrmDepartmentReference[],
): readonly IHrmDepartmentReference[] => {
  const byId = new Map<number, IHrmDepartmentReference>();
  departments.forEach((department) => byId.set(department.id, department));
  return Array.from(byId.values());
};

export class HrmPrimaryDepartmentPolicy {
  public static resolve(input: IHrmPrimaryDepartmentInput): HrmPrimaryDepartmentResolution {
    const departmentL3 = uniqueDepartments(input.departmentL3);
    const departmentL2 = uniqueDepartments(input.departmentL2);
    let level = 1;
    let candidates: readonly IHrmDepartmentReference[] = [input.center];
    if (departmentL3.length > 0) {
      level = 3;
      candidates = departmentL3;
    } else if (departmentL2.length > 0) {
      level = 2;
      candidates = departmentL2;
    }

    if (candidates.length === 1) {
      return { status: 'Resolved', department: candidates[0] };
    }

    return {
      status: 'Ambiguous',
      department: input.center,
      message: `Có nhiều phòng ban cấp ${level} trên hồ sơ HRM: ${candidates
        .map((department) => department.code)
        .join(', ')}.`,
    };
  }
}
