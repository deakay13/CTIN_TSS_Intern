# ADM TSS Employee Full Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox - [ ] syntax for tracking.

**Goal:** Replace the employee-picker flow in ADM > Nhân sự TSS with a safe full reconciliation of the configured TK department tree from TestSite into TSS_Employees.

**Architecture:** The employee page confirms and displays a synchronization result, while TssEmployeeViewModel invokes a Service use case. A pure policy produces deterministic create, update, deactivate, and skip operations from fresh HRM and strict TSS snapshots; the Service applies them sequentially and retains the existing primary-leader safety policy. The old HrmSyncPanel flow remains unchanged for SupportTeamMasterDetailPanel.

**Tech Stack:** TypeScript 4.7, React 17, Fluent UI v8, SPFx 1.20, SharePoint REST repositories, Jest 29 with ts-jest.

---

## File structure and responsibilities

| File | Change |
| --- | --- |
| src/features/supportOrganization/domain/models/TssEmployeeSynchronization.ts | New synchronization operation, issue, plan, and result contracts. |
| src/features/supportOrganization/domain/models/index.ts | Re-export the new domain contracts. |
| src/features/supportOrganization/domain/policies/TssEmployeeSynchronizationPolicy.ts | New pure reconciliation policy; no SharePoint or React dependency. |
| src/features/supportOrganization/domain/policies/index.ts | Re-export the new policy through the feature policy barrel. |
| src/features/supportOrganization/repositories/IHrmReadRepository.ts | Add the fresh full-TK snapshot contract. |
| src/features/supportOrganization/repositories/SharePointHrmReadRepository.ts | Read LST_Departments and LST_Employees freshly and paginated from TestSite, then join them within the feature repository. |
| src/features/supportOrganization/repositories/mocks/HrmReadRepositoryMock.ts | Implement the fresh snapshot contract for unit tests and mock ADM mode. |
| src/features/supportOrganization/repositories/ITssEmployeeRepository.ts | Add a strict TSS snapshot contract that throws on read failure. |
| src/features/supportOrganization/repositories/SharePointTssEmployeeRepository.ts | Preserve legacy soft getAll behavior, add strict snapshot reading, and serialize source-owned fields on update. |
| src/features/supportOrganization/repositories/mocks/TssEmployeeRepositoryMock.ts | Implement the strict snapshot contract. |
| src/features/supportOrganization/services/SupportOrganizationService.ts | Orchestrate the full synchronization use case and primary-leader safety check. |
| src/features/supportOrganization/ui/viewModels/TssEmployeeViewModel.ts | Expose synchronization loading, result, retry, and table reload state. |
| src/features/supportOrganization/ui/components/TssEmployeeListPanel.tsx | Replace the employee picker with ConfirmDialog, result feedback, and retry. Preserve the existing user change that labels the button Đồng bộ with the Sync icon. |
| src/features/supportOrganization/pages/AdmHubPage.tsx | Remove the now-unused employee-panel RBAC callback and prop only. |
| test/features/supportOrganization/domain/policies/TssEmployeeSynchronizationPolicy.test.ts | New policy decision-matrix tests. |
| test/features/supportOrganization/repositories/SharePointHrmReadRepository.test.ts | New fresh TestSite read and source-mapping tests. |
| test/features/supportOrganization/repositories/SharePointTssEmployeeRepository.test.ts | New strict snapshot and update-payload tests. |
| test/features/supportOrganization/services/SupportOrganizationService.test.ts | Add full-sync orchestration, authorization, safety, and partial-failure tests. |
| test/features/supportOrganization/ui/TssEmployeeFullSyncViewModel.test.ts | New isolated ViewModel loading, result, error, and reload tests. |
| test/features/supportOrganization/ui/TssEmployeeListPanel.test.tsx | New confirmation and no-picker rendering test. |

Do not modify src/core, HrmSyncPanel.tsx, SupportTeamMasterDetailPanel.tsx, SharePoint list schema, environment files, dependencies, or unrelated reporting changes in the existing dirty worktree.

### Task 1: Define and test the pure synchronization policy

**Files:**
- Create: src/features/supportOrganization/domain/models/TssEmployeeSynchronization.ts
- Modify: src/features/supportOrganization/domain/models/index.ts:1-6
- Create: src/features/supportOrganization/domain/policies/TssEmployeeSynchronizationPolicy.ts
- Modify: src/features/supportOrganization/domain/policies/index.ts:1-6
- Test: test/features/supportOrganization/domain/policies/TssEmployeeSynchronizationPolicy.test.ts

- [ ] **Step 1: Write the failing policy decision-matrix test**

Create the test file with fixtures that cover creation, manual Inactive preservation, inactive HRM status, absent-source deactivation, invalid source identity, duplicate source identity, and duplicate target identity:

~~~typescript
import { TssEmployeeSynchronizationPolicy } from '../../../../../src/features/supportOrganization/domain/policies/TssEmployeeSynchronizationPolicy';
import type { IHrmEmployeeSnapshot, ITssEmployee } from '../../../../../src/features/supportOrganization/domain/models';

const source = (overrides: Partial<IHrmEmployeeSnapshot> = {}): IHrmEmployeeSnapshot => ({
  employeeId: 'NV100',
  upn: 'nv100@ctin.vn',
  displayName: 'Nguyễn Văn Một Trăm',
  email: 'nv100@ctin.vn',
  jobTitle: 'Kỹ sư',
  departmentId: 'TK',
  departmentName: 'Trung tâm TK',
  employmentStatus: 'Active',
  region: 'Bắc',
  ...overrides,
});

const target = (overrides: Partial<ITssEmployee> = {}): ITssEmployee => ({
  id: '100',
  employeeId: 'NV100',
  upn: 'nv100@ctin.vn',
  displayName: 'Tên cũ',
  email: 'nv100@ctin.vn',
  jobTitle: 'Chức danh cũ',
  departmentId: 'TK',
  departmentName: 'TK',
  isTssAllocated: true,
  tssRole: 'Coordinator',
  status: 'Active',
  region: 'Bắc',
  createdDate: '2026-01-01T00:00:00.000Z',
  modifiedDate: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

describe('TssEmployeeSynchronizationPolicy', () => {
  it('creates only Active or Probation source records that do not exist in TSS', () => {
    const plan = TssEmployeeSynchronizationPolicy.buildPlan(
      [source(), source({ employeeId: 'NV101', email: 'nv101@ctin.vn', upn: 'nv101@ctin.vn', employmentStatus: 'Probation' })],
      [],
    );

    expect(plan.operations.map((operation) => operation.kind)).toEqual(['create', 'create']);
  });

  it('updates an existing manually Inactive employee without scheduling reactivation', () => {
    const plan = TssEmployeeSynchronizationPolicy.buildPlan([source()], [target({ status: 'Inactive', isTssAllocated: false })]);
    expect(plan.operations).toEqual([
      expect.objectContaining({ kind: 'update', deactivate: false }),
    ]);
  });

  it('schedules deactivation for an existing OnLeave employee and an employee absent from a reliable source', () => {
    const plan = TssEmployeeSynchronizationPolicy.buildPlan(
      [source({ employmentStatus: 'OnLeave' })],
      [target(), target({ id: '101', employeeId: 'NV101', email: 'nv101@ctin.vn', upn: 'nv101@ctin.vn' })],
    );

    expect(plan.operations).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'update', deactivate: true, target: expect.objectContaining({ id: '100' }) }),
      expect.objectContaining({ kind: 'deactivate', target: expect.objectContaining({ id: '101' }) }),
    ]));
  });

  it('does not schedule absent-source deactivations when source identity errors make the snapshot unreliable', () => {
    const plan = TssEmployeeSynchronizationPolicy.buildPlan(
      [source({ employeeId: '', email: '' })],
      [target({ employeeId: 'NV999' })],
    );

    expect(plan.operations).toEqual([]);
    expect(plan.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'invalid-source' }),
      expect.objectContaining({ kind: 'source-snapshot-unreliable' }),
    ]));
  });

  it('skips a source record with a duplicate source or duplicate TSS employee key', () => {
    const duplicateSource = TssEmployeeSynchronizationPolicy.buildPlan([source(), source()], []);
    const duplicateTarget = TssEmployeeSynchronizationPolicy.buildPlan(
      [source()],
      [target(), target({ id: '101' })],
    );

    expect(duplicateSource.issues).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'duplicate-source' })]));
    expect(duplicateTarget.issues).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'duplicate-target' })]));
    expect(duplicateTarget.operations).toEqual([]);
  });
});
~~~

- [ ] **Step 2: Run the policy test and verify it fails because the new policy does not exist**

Run:

~~~powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/domain/policies/TssEmployeeSynchronizationPolicy.test.ts
~~~

Expected: FAIL with a module-not-found error for TssEmployeeSynchronizationPolicy.

- [ ] **Step 3: Add the synchronization contracts and minimal deterministic policy**

Create src/features/supportOrganization/domain/models/TssEmployeeSynchronization.ts:

~~~typescript
import type { IHrmEmployeeSnapshot } from './HrmEmployee';
import type { ITssEmployee } from './TssEmployee';

export type TssEmployeeSyncIssueKind =
  | 'invalid-source'
  | 'duplicate-source'
  | 'invalid-target'
  | 'duplicate-target'
  | 'source-snapshot-unreliable'
  | 'deactivation-blocked'
  | 'persistence-failed';

export interface ITssEmployeeSyncIssue {
  kind: TssEmployeeSyncIssueKind;
  employeeId?: string;
  message: string;
}

export type TssEmployeeSyncOperation =
  | { kind: 'create'; source: IHrmEmployeeSnapshot }
  | { kind: 'update'; source: IHrmEmployeeSnapshot; target: ITssEmployee; deactivate: boolean }
  | { kind: 'deactivate'; target: ITssEmployee };

export interface ITssEmployeeSynchronizationPlan {
  operations: readonly TssEmployeeSyncOperation[];
  issues: readonly ITssEmployeeSyncIssue[];
}

export interface ITssEmployeeSynchronizationResult {
  createdCount: number;
  updatedCount: number;
  deactivatedCount: number;
  skippedCount: number;
  warnings: readonly ITssEmployeeSyncIssue[];
  failures: readonly ITssEmployeeSyncIssue[];
}
~~~

Append the export in src/features/supportOrganization/domain/models/index.ts:

~~~typescript
export * from './TssEmployeeSynchronization';
~~~

Append the policy barrel export in src/features/supportOrganization/domain/policies/index.ts:

~~~typescript
export * from './TssEmployeeSynchronizationPolicy';
~~~

Create src/features/supportOrganization/domain/policies/TssEmployeeSynchronizationPolicy.ts:

~~~typescript
import { normalizeEmployeeIdentity } from '../EmployeeIdentity';
import type { IHrmEmployeeSnapshot, ITssEmployee } from '../models';
import type {
  ITssEmployeeSyncIssue,
  ITssEmployeeSynchronizationPlan,
  TssEmployeeSyncOperation,
} from '../models/TssEmployeeSynchronization';

const isEligibleForCreation = (status: IHrmEmployeeSnapshot['employmentStatus']): boolean =>
  status === 'Active' || status === 'Probation';

export class TssEmployeeSynchronizationPolicy {
  public static buildPlan(
    sourceEmployees: readonly IHrmEmployeeSnapshot[],
    tssEmployees: readonly ITssEmployee[],
  ): ITssEmployeeSynchronizationPlan {
    const issues: ITssEmployeeSyncIssue[] = [];
    const validSourceByKey = new Map<string, IHrmEmployeeSnapshot>();
    let sourceSnapshotHasIdentityError = false;

    sourceEmployees.forEach((source) => {
      const key = normalizeEmployeeIdentity(source.employeeId);
      const email = normalizeEmployeeIdentity(source.email || source.upn);
      if (!key || !email) {
        sourceSnapshotHasIdentityError = true;
        issues.push({
          kind: 'invalid-source',
          employeeId: source.employeeId || undefined,
          message: 'Bản ghi HRM thiếu mã nhân viên hoặc email nên không được đồng bộ.',
        });
        return;
      }
      if (validSourceByKey.has(key)) {
        sourceSnapshotHasIdentityError = true;
        issues.push({
          kind: 'duplicate-source',
          employeeId: source.employeeId,
          message: 'Mã nhân viên xuất hiện trùng trong snapshot HRM nên không được đồng bộ.',
        });
        return;
      }
      validSourceByKey.set(key, source);
    });

    const targetsByKey = new Map<string, ITssEmployee[]>();
    tssEmployees.forEach((target) => {
      const key = normalizeEmployeeIdentity(target.employeeId);
      if (!key) {
        issues.push({
          kind: 'invalid-target',
          employeeId: target.id,
          message: 'Bản ghi TSS thiếu mã nhân viên nên không được thay đổi tự động.',
        });
        return;
      }
      const targets = targetsByKey.get(key) || [];
      targets.push(target);
      targetsByKey.set(key, targets);
    });

    const targetByKey = new Map<string, ITssEmployee>();
    const ambiguousTargetKeys = new Set<string>();
    targetsByKey.forEach((targets, key) => {
      if (targets.length !== 1) {
        ambiguousTargetKeys.add(key);
        issues.push({
          kind: 'duplicate-target',
          employeeId: targets[0].employeeId,
          message: 'Mã nhân viên trùng trong TSS nên không được thay đổi tự động.',
        });
        return;
      }
      targetByKey.set(key, targets[0]);
    });

    const operations: TssEmployeeSyncOperation[] = [];
    validSourceByKey.forEach((source, key) => {
      if (ambiguousTargetKeys.has(key)) return;
      const target = targetByKey.get(key);
      if (!target) {
        if (isEligibleForCreation(source.employmentStatus)) {
          operations.push({ kind: 'create', source });
        }
        return;
      }
      operations.push({
        kind: 'update',
        source,
        target,
        deactivate: !isEligibleForCreation(source.employmentStatus),
      });
    });

    if (sourceSnapshotHasIdentityError) {
      issues.push({
        kind: 'source-snapshot-unreliable',
        message: 'Snapshot HRM có lỗi định danh; hệ thống không tự vô hiệu hóa nhân sự vắng mặt trong nguồn.',
      });
    } else {
      targetByKey.forEach((target, key) => {
        if (!validSourceByKey.has(key)) {
          operations.push({ kind: 'deactivate', target });
        }
      });
    }

    return { operations, issues };
  }
}
~~~

- [ ] **Step 4: Run the policy test and verify it passes**

Run:

~~~powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/domain/policies/TssEmployeeSynchronizationPolicy.test.ts
~~~

Expected: PASS with five passing policy tests.

- [ ] **Step 5: Verify policy boundaries**

Confirm the policy has no imports from React, Service, Repository, SharePoint, or Fluent UI. It must only classify source and target snapshots; it must not perform persistence or deactivation safety checks.

### Task 2: Implement fresh, paginated HRM snapshots from TestSite

**Files:**
- Modify: src/features/supportOrganization/repositories/IHrmReadRepository.ts:1-6
- Modify: src/features/supportOrganization/repositories/SharePointHrmReadRepository.ts:1-136
- Modify: src/features/supportOrganization/repositories/mocks/HrmReadRepositoryMock.ts:1-94
- Test: test/features/supportOrganization/repositories/SharePointHrmReadRepository.test.ts

- [ ] **Step 1: Write the failing repository test for fresh TestSite reads**

Create test/features/supportOrganization/repositories/SharePointHrmReadRepository.test.ts. Mock two TestSite lists, use a department tree rooted at TTTK, and assert that Title takes precedence over Account.Title and two synchronization reads invoke both list queries twice:

~~~typescript
import ListRepository from '@core/repositories/ListRepository';
import { SharePointHrmReadRepository } from '../../../../src/features/supportOrganization/repositories/SharePointHrmReadRepository';

const departments = [
  {
    Id: 1,
    Code: 'TTTK',
    Title: 'Trung tâm TK',
    Members: { results: [{ EMail: 'nv100@ctin.vn', Title: 'Tên từ phòng ban' }] },
  },
];

const employees = [
  {
    Id: 10,
    Code: 'NV100',
    Title: 'Nguyễn Văn Có Dấu',
    Account: { EMail: 'nv100@ctin.vn', Title: 'Nguyen Van Khong Dau' },
    JobTitle: { JobTitle: 'Kỹ sư' },
    WorkLocation: 'Hà Nội',
    EmploymentStatus: 'Thử việc',
  },
];

describe('SharePointHrmReadRepository', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reads both TestSite lists freshly on every synchronization snapshot', async () => {
    const getAllItems = jest.spyOn(ListRepository.prototype as any, 'getAllItems')
      .mockImplementation(async (listTitle: string) => listTitle === 'LST_Departments' ? departments : employees);
    const repository = new SharePointHrmReadRepository({} as any, 'TTTK');

    const first = await repository.getAllTssScopeEmployees();
    const second = await repository.getAllTssScopeEmployees();

    expect(first).toEqual([
      expect.objectContaining({
        employeeId: 'NV100',
        displayName: 'Nguyễn Văn Có Dấu',
        employmentStatus: 'Probation',
        region: 'Bắc',
      }),
    ]);
    expect(second).toHaveLength(1);
    expect(getAllItems).toHaveBeenCalledTimes(4);
  });

  it('does not synthesize an employee code when the TestSite detail has no Code', async () => {
    jest.spyOn(ListRepository.prototype as any, 'getAllItems')
      .mockImplementation(async (listTitle: string) => listTitle === 'LST_Departments' ? departments : [{ ...employees[0], Code: '' }]);
    const repository = new SharePointHrmReadRepository({} as any, 'TTTK');

    const snapshot = await repository.getAllTssScopeEmployees();

    expect(snapshot[0].employeeId).toBe('');
  });
});
~~~

- [ ] **Step 2: Run the repository test and verify it fails because the fresh snapshot method is missing**

Run:

~~~powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/repositories/SharePointHrmReadRepository.test.ts
~~~

Expected: FAIL because getAllTssScopeEmployees is not defined.

- [ ] **Step 3: Add the full-scope HRM contract and mock implementation**

Change src/features/supportOrganization/repositories/IHrmReadRepository.ts to:

~~~typescript
import { IHrmEmployeeSnapshot } from '../domain/models';

export interface IHrmReadRepository {
  getAllTssScopeEmployees(): Promise<IHrmEmployeeSnapshot[]>;
  searchHrmEmployees(query: string, departmentId?: string): Promise<IHrmEmployeeSnapshot[]>;
  getHrmEmployeeById(employeeId: string): Promise<IHrmEmployeeSnapshot | null>;
}
~~~

Add this method to HrmReadRepositoryMock before searchHrmEmployees:

~~~typescript
  public async getAllTssScopeEmployees(): Promise<IHrmEmployeeSnapshot[]> {
    return this._employees.map((employee) => ({ ...employee }));
  }
~~~

- [ ] **Step 4: Add a feature-local fresh query without changing the manual picker path**

In SharePointHrmReadRepository.ts, retain the existing DepartmentRepository, searchHrmEmployees, and getHrmEmployeeById behavior for HrmSyncPanel. Add a separate ListRepository that targets ENV_HRM_TARGET_SITE_URL for getAllTssScopeEmployees only, and use the existing HrmCenterDirectoryService for tree selection.

Use these source shapes and helpers in the repository:

~~~typescript
import type { WebPartContext } from '@microsoft/sp-webpart-base';
import {
  ENV_DEPAMENTS_TITLES_LIST_TITLE,
  ENV_EMPLOYEES_LIST_TITLE,
  ENV_HRM_TARGET_SITE_URL,
  ENV_TSS_HRM_SUPPORT_CENTER_DEPARTMENT_CODE,
} from '@config/EnvConfig';
import DepartmentRepository, { IHrmEmployeeDetail } from '@core/repositories/DepartmentRepository';
import ListRepository from '@core/repositories/ListRepository';
import type { IDepartmentSPItem } from '@core/repositories';
import type { IHrmEmployeeSnapshot } from '../domain/models';
import type { IHrmReadRepository } from './IHrmReadRepository';
import HrmCenterDirectoryService from '../services/HrmCenterDirectoryService';

interface IEmployeeSourceItem {
  Id: number;
  Title?: string | null;
  Code?: string | null;
  AccountEmail?: string | null;
  Account?: { EMail?: string | null; Email?: string | null; Title?: string | null } | null;
  JobTitle?: string | { JobTitle?: string; Title?: string } | null;
  WorkLocation?: string | null;
  EmploymentStatus?: string | null;
}

const DEPARTMENT_SELECT = [
  'Id', 'Title', 'Code', 'ParentDepartment/Id',
  'Members/EMail', 'Members/Title',
  'Manager/EMail', 'Manager/Title',
  'DeputyManager/EMail', 'DeputyManager/Title',
  'Collaborators/EMail', 'Collaborators/Title',
];

const EMPLOYEE_SELECT = [
  'Id', 'Title', 'Code', 'AccountEmail', 'Account/EMail', 'Account/Title',
  'JobTitle/Id', 'JobTitle/JobTitle', 'JobTitle/Title',
  'WorkLocation', 'EmploymentStatus',
];

const normalize = (value?: string | null): string => (value || '').trim().toLowerCase();

const getEmail = (item: IEmployeeSourceItem): string =>
  normalize(item.Account?.EMail || item.Account?.Email || item.AccountEmail);

const getDisplayName = (item: IEmployeeSourceItem, fallback: string): string =>
  item.Title?.trim() || item.Account?.Title?.trim() || fallback;

const getJobTitle = (value: IEmployeeSourceItem['JobTitle']): string => {
  if (typeof value === 'string') return value.trim();
  return value?.JobTitle?.trim() || value?.Title?.trim() || '';
};

const mapEmploymentStatus = (value?: string | null): IHrmEmployeeSnapshot['employmentStatus'] => {
  switch ((value || '').trim()) {
    case 'Thử việc': return 'Probation';
    case 'Nghỉ việc': return 'Resigned';
    case 'Nghỉ hưu': return 'Retired';
    case 'Nghỉ phép':
    case 'Tạm hoãn hợp đồng': return 'OnLeave';
    case 'Đang làm việc':
    case 'Chính thức':
    default: return 'Active';
  }
};
~~~

Implement getAllTssScopeEmployees with one fresh paginated query per list:

~~~typescript
  public async getAllTssScopeEmployees(): Promise<IHrmEmployeeSnapshot[]> {
    const synchronizedAt = new Date();
    const results = await Promise.all([
      this.hrmListRepository.getAllItems<IDepartmentSPItem>(this.departmentsListTitle, {
        select: DEPARTMENT_SELECT,
        expand: ['ParentDepartment', 'Members', 'Manager', 'DeputyManager', 'Collaborators'],
      }),
      this.hrmListRepository.getAllItems<IEmployeeSourceItem>(this.employeesListTitle, {
        select: EMPLOYEE_SELECT,
        expand: ['Account', 'JobTitle'],
      }),
    ]);
    const departments = results[0];
    const employeeItems = results[1];
    const detailsByEmail = new Map<string, IEmployeeSourceItem>();

    employeeItems.forEach((item) => {
      const email = getEmail(item);
      if (email && !detailsByEmail.has(email)) {
        detailsByEmail.set(email, item);
      }
    });

    const centerEmployees = this.directoryService.getCenterEmployees(
      departments,
      this.centerDeptCode,
      synchronizedAt,
    );

    return centerEmployees.map((centerEmployee) => {
      const detail = detailsByEmail.get(normalize(centerEmployee.email));
      const email = normalize(detail ? getEmail(detail) : centerEmployee.email);
      const workLocation = detail?.WorkLocation?.trim() || '';
      return {
        employeeId: detail?.Code?.trim() || '',
        upn: email,
        displayName: detail ? getDisplayName(detail, centerEmployee.displayName) : centerEmployee.displayName,
        email,
        jobTitle: detail ? getJobTitle(detail.JobTitle) : '',
        departmentId: centerEmployee.departments[0]?.code || this.centerDeptCode,
        departmentName: centerEmployee.departments[0]?.name || this.centerDeptCode,
        employmentStatus: mapEmploymentStatus(detail?.EmploymentStatus),
        workLocation,
        region: this.mapRegion(workLocation),
      };
    });
  }
~~~

Keep mapRegion as a private helper that maps Hà Nội or Bắc to Bắc, Đà Nẵng or Trung to Trung, Hồ Chí Minh or Nam to Nam, and defaults to Bắc. Constructor fields must be:

~~~typescript
  private readonly deptRepo: DepartmentRepository;
  private readonly hrmListRepository: ListRepository;
  private readonly directoryService = new HrmCenterDirectoryService();
  private readonly departmentsListTitle = ENV_DEPAMENTS_TITLES_LIST_TITLE || 'LST_Departments';
  private readonly employeesListTitle = ENV_EMPLOYEES_LIST_TITLE || 'LST_Employees';

  public constructor(
    context: WebPartContext,
    private readonly centerDeptCode: string = ENV_TSS_HRM_SUPPORT_CENTER_DEPARTMENT_CODE || 'TK',
  ) {
    this.deptRepo = new DepartmentRepository(context);
    this.hrmListRepository = new ListRepository(context, ENV_HRM_TARGET_SITE_URL);
  }
~~~

Do not alter the current cached searchHrmEmployees or getHrmEmployeeById implementation used by HrmSyncPanel. The new getAllTssScopeEmployees method must not generate synthetic NV identifiers; it returns an empty employeeId for a malformed source row so the synchronization policy can report it safely.

- [ ] **Step 5: Run the repository test and verify it passes**

Run:

~~~powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/repositories/SharePointHrmReadRepository.test.ts
~~~

Expected: PASS. The spy records four direct list reads across two calls, proving the synchronization path does not reuse the DepartmentRepository static cache.

- [ ] **Step 6: Verify SharePoint query safety**

Confirm both queries use getAllItems pagination, no top value of 5000 or more, and every selected Person or Lookup sub-property has its corresponding expand entry.

### Task 3: Add a strict TSS snapshot and source-field persistence

**Files:**
- Modify: src/features/supportOrganization/repositories/ITssEmployeeRepository.ts:1-9
- Modify: src/features/supportOrganization/repositories/SharePointTssEmployeeRepository.ts:15-138
- Modify: src/features/supportOrganization/repositories/mocks/TssEmployeeRepositoryMock.ts:64-112
- Test: test/features/supportOrganization/repositories/SharePointTssEmployeeRepository.test.ts

- [ ] **Step 1: Write the failing strict-snapshot and update-payload tests**

Create test/features/supportOrganization/repositories/SharePointTssEmployeeRepository.test.ts:

~~~typescript
import { SharePointTssEmployeeRepository } from '../../../../src/features/supportOrganization/repositories/SharePointTssEmployeeRepository';

describe('SharePointTssEmployeeRepository', () => {
  it('throws from the strict synchronization snapshot while legacy getAll remains soft', async () => {
    const repository = new SharePointTssEmployeeRepository({} as any);
    jest.spyOn(repository as any, 'getAllItems').mockRejectedValue(new Error('SharePoint unavailable'));

    await expect(repository.getAllForSynchronization()).rejects.toThrow('SharePoint unavailable');
    await expect(repository.getAll()).resolves.toEqual([]);
  });

  it('serializes only source-owned fields and status for a sync update', async () => {
    const repository = new SharePointTssEmployeeRepository({} as any);
    const updateItem = jest.spyOn(repository as any, 'updateItem').mockResolvedValue({});
    jest.spyOn(repository as any, 'getItemById').mockResolvedValue({
      Id: 10,
      EmployeeKey: 'NV100',
      FullName: 'Nguyễn Văn Mới',
      Email: 'nv100@ctin.vn',
      DepartmentCode: 'TK',
      JobTitle: 'Kỹ sư mới',
      Region: 'Bắc',
      IsTssActive: false,
      TssRole: 'Coordinator',
    });

    await repository.update('10', {
      displayName: 'Nguyễn Văn Mới',
      email: 'nv100@ctin.vn',
      upn: 'nv100@ctin.vn',
      departmentId: 'TK',
      jobTitle: 'Kỹ sư mới',
      region: 'Bắc',
      status: 'Inactive',
      isTssAllocated: false,
    });

    expect(updateItem).toHaveBeenCalledWith(
      'TSS_Employees',
      10,
      expect.objectContaining({
        Title: 'Nguyễn Văn Mới',
        FullName: 'Nguyễn Văn Mới',
        Email: 'nv100@ctin.vn',
        DepartmentCode: 'TK',
        JobTitle: 'Kỹ sư mới',
        Region: 'Bắc',
        IsTssActive: false,
      }),
    );
    expect((updateItem.mock.calls[0][2] as Record<string, unknown>).TssRole).toBeUndefined();
  });
});
~~~

- [ ] **Step 2: Run the repository tests and verify they fail**

Run:

~~~powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/repositories/SharePointTssEmployeeRepository.test.ts
~~~

Expected: FAIL because getAllForSynchronization and the source-field update serialization do not exist.

- [ ] **Step 3: Add the strict snapshot contract without changing legacy consumers**

Change ITssEmployeeRepository.ts to:

~~~typescript
import { ITssEmployee } from '../domain/models';

export interface ITssEmployeeRepository {
  getAll(): Promise<ITssEmployee[]>;
  getAllForSynchronization(): Promise<ITssEmployee[]>;
  getByEmployeeId(employeeId: string): Promise<ITssEmployee | null>;
  getByUpn(upn: string): Promise<ITssEmployee | null>;
  add(employee: Omit<ITssEmployee, 'id' | 'createdDate' | 'modifiedDate'>): Promise<ITssEmployee>;
  update(id: string, updates: Partial<ITssEmployee>): Promise<ITssEmployee>;
}
~~~

Refactor the top of SharePointTssEmployeeRepository so getAll delegates to the strict method only inside its existing soft error boundary:

~~~typescript
  public async getAll(): Promise<ITssEmployee[]> {
    try {
      return await this.getAllForSynchronization();
    } catch (error) {
      console.warn('[SharePointTssEmployeeRepository] Failed to fetch TSS_Employees:', error);
      return [];
    }
  }

  public async getAllForSynchronization(): Promise<ITssEmployee[]> {
    const items = await this.getAllItems<any>(this.listTitle);
    console.log('[SharePointTssEmployeeRepository] Loaded strict TSS_Employees count:', items.length);
    return items.map((item) => this.mapToTssEmployee(item));
  }
~~~

Add the same strict method to TssEmployeeRepositoryMock:

~~~typescript
  public async getAllForSynchronization(): Promise<ITssEmployee[]> {
    return this.getAll();
  }
~~~

- [ ] **Step 4: Extend update serialization only for source-owned fields**

Replace the opening update field mapping with:

~~~typescript
    if (updates.displayName !== undefined) {
      itemData.Title = updates.displayName;
      itemData.FullName = updates.displayName;
    }
    if (updates.email !== undefined || updates.upn !== undefined) {
      itemData.Email = updates.email || updates.upn || '';
    }
    if (updates.departmentId !== undefined || updates.departmentName !== undefined) {
      itemData.DepartmentCode = updates.departmentId || updates.departmentName || '';
    }
    if (updates.status !== undefined) itemData.IsTssActive = updates.status === 'Active';
    if (updates.isTssAllocated !== undefined) itemData.IsTssActive = updates.isTssAllocated;
    if (updates.jobTitle !== undefined) itemData.JobTitle = updates.jobTitle;
    if (updates.region !== undefined) itemData.Region = updates.region;
    if (updates.tssRole !== undefined) itemData.TssRole = updates.tssRole;
    itemData.LastSyncedAt = new Date().toISOString();
~~~

Do not add or mutate EmployeeKey during synchronization. The employee code remains the reconciliation key. Do not alter mapToTssEmployee or the legacy allocation behavior.

- [ ] **Step 5: Run the TSS repository tests and verify they pass**

Run:

~~~powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/repositories/SharePointTssEmployeeRepository.test.ts
~~~

Expected: PASS. A strict source read rejects, the legacy list remains soft, and a source update does not write TssRole.

### Task 4: Orchestrate full synchronization in SupportOrganizationService

**Files:**
- Modify: src/features/supportOrganization/services/SupportOrganizationService.ts:1-198
- Modify: test/features/supportOrganization/services/SupportOrganizationService.test.ts

- [ ] **Step 1: Write failing Service tests for the approved business rules**

Append tests that use the existing mocks plus spies:

~~~typescript
describe('synchronizeTssEmployees', () => {
  it('creates a new active source employee with the Employee role', async () => {
    jest.spyOn(hrmRepo, 'getAllTssScopeEmployees').mockResolvedValue([
      {
        employeeId: 'NV004',
        upn: 'user.test@ctin.vn',
        displayName: 'Chuyên viên Kiểm thử',
        email: 'user.test@ctin.vn',
        jobTitle: 'Software Tester',
        departmentId: 'TK',
        departmentName: 'Trung tâm TK',
        employmentStatus: 'Active',
        region: 'Bắc',
      },
    ]);

    const result = await service.synchronizeTssEmployees();
    const employees = await tssEmpRepo.getAllForSynchronization();

    expect(result.createdCount).toBe(1);
    expect(employees).toEqual(expect.arrayContaining([
      expect.objectContaining({ employeeId: 'NV004', tssRole: TSS_ROLES.EMPLOYEE, status: 'Active' }),
    ]));
  });

  it('preserves a manually Inactive employee when HRM says Active', async () => {
    const existing = (await tssEmpRepo.getAllForSynchronization()).find((employee) => employee.employeeId === 'NV001')!;
    await tssEmpRepo.update(existing.id, { status: 'Inactive', isTssAllocated: false, tssRole: TSS_ROLES.COORDINATOR });
    jest.spyOn(hrmRepo, 'getAllTssScopeEmployees').mockResolvedValue([
      {
        employeeId: 'NV001',
        upn: 'admin@ctin.vn',
        displayName: 'Admin được đổi tên',
        email: 'admin@ctin.vn',
        jobTitle: 'System Administrator',
        departmentId: 'TK',
        departmentName: 'Trung tâm TK',
        employmentStatus: 'Active',
        region: 'Bắc',
      },
    ]);

    await service.synchronizeTssEmployees();
    const updated = (await tssEmpRepo.getAllForSynchronization()).find((employee) => employee.employeeId === 'NV001')!;

    expect(updated.status).toBe('Inactive');
    expect(updated.tssRole).toBe(TSS_ROLES.COORDINATOR);
    expect(updated.displayName).toBe('Admin được đổi tên');
  });

  it('warns and leaves an active primary leader unchanged when deactivation is required', async () => {
    jest.spyOn(hrmRepo, 'getAllTssScopeEmployees').mockResolvedValue([
      {
        employeeId: 'NV002',
        upn: 'lead.hn@ctin.vn',
        displayName: 'Trưởng nhóm Hà Nội',
        email: 'lead.hn@ctin.vn',
        jobTitle: 'Team Leader',
        departmentId: 'TK',
        departmentName: 'Trung tâm TK',
        employmentStatus: 'OnLeave',
        region: 'Bắc',
      },
    ]);

    const result = await service.synchronizeTssEmployees();
    const employee = (await tssEmpRepo.getAllForSynchronization()).find((item) => item.employeeId === 'NV002')!;

    expect(employee.status).toBe('Active');
    expect(result.warnings).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'deactivation-blocked', employeeId: 'NV002' }),
    ]));
  });

  it('deactivates a non-primary employee when HRM reports OnLeave', async () => {
    jest.spyOn(hrmRepo, 'getAllTssScopeEmployees').mockResolvedValue([
      {
        employeeId: 'NV001', upn: 'admin@ctin.vn', displayName: 'Admin CTIN',
        email: 'admin@ctin.vn', jobTitle: 'System Administrator', departmentId: 'TK',
        departmentName: 'Trung tâm TK', employmentStatus: 'Active', region: 'Bắc',
      },
      {
        employeeId: 'NV002', upn: 'lead.hn@ctin.vn', displayName: 'Trưởng nhóm Hà Nội',
        email: 'lead.hn@ctin.vn', jobTitle: 'Team Leader', departmentId: 'TK',
        departmentName: 'Trung tâm TK', employmentStatus: 'Active', region: 'Bắc',
      },
      {
        employeeId: 'NV003', upn: 'agent.hn@ctin.vn', displayName: 'Kỹ thuật viên Hà Nội',
        email: 'agent.hn@ctin.vn', jobTitle: 'Support Engineer', departmentId: 'TK',
        departmentName: 'Trung tâm TK', employmentStatus: 'OnLeave', region: 'Bắc',
      },
    ]);

    const result = await service.synchronizeTssEmployees();
    const employee = (await tssEmpRepo.getAllForSynchronization()).find((item) => item.employeeId === 'NV003')!;

    expect(employee.status).toBe('Inactive');
    expect(result.deactivatedCount).toBe(1);
  });

  it('does not write when the strict TSS snapshot fails', async () => {
    jest.spyOn(tssEmpRepo, 'getAllForSynchronization').mockRejectedValue(new Error('TSS read failed'));
    const add = jest.spyOn(tssEmpRepo, 'add');
    const update = jest.spyOn(tssEmpRepo, 'update');

    await expect(service.synchronizeTssEmployees()).rejects.toThrow('TSS read failed');
    expect(add).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });
});
~~~

- [ ] **Step 2: Run the Service test and verify it fails**

Run:

~~~powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/services/SupportOrganizationService.test.ts
~~~

Expected: FAIL because synchronizeTssEmployees is not implemented.

- [ ] **Step 3: Add the full synchronization use case**

Replace the existing TssRole import in SupportOrganizationService.ts and add these imports:

~~~typescript
import { TssRole, TSS_ROLES } from '../constants';
import { TssEmployeeSynchronizationPolicy } from '../domain/policies/TssEmployeeSynchronizationPolicy';
import type {
  ITssEmployeeSyncIssue,
  ITssEmployeeSynchronizationResult,
  TssEmployeeSyncOperation,
} from '../domain/models/TssEmployeeSynchronization';
import { normalizeEmployeeIdentity } from '../domain/EmployeeIdentity';
~~~

Add the following methods before updateEmployeeStatus:

~~~typescript
  public async synchronizeTssEmployees(): Promise<ITssEmployeeSynchronizationResult> {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_EMPLOYEE_SYNC);

    const snapshots = await Promise.all([
      this.hrmRepo.getAllTssScopeEmployees(),
      this.tssEmpRepo.getAllForSynchronization(),
    ]);
    const sourceEmployees = snapshots[0];
    const existingEmployees = snapshots[1];
    const plan = TssEmployeeSynchronizationPolicy.buildPlan(sourceEmployees, existingEmployees);
    const result: {
      createdCount: number;
      updatedCount: number;
      deactivatedCount: number;
      skippedCount: number;
      warnings: ITssEmployeeSyncIssue[];
      failures: ITssEmployeeSyncIssue[];
    } = {
      createdCount: 0,
      updatedCount: 0,
      deactivatedCount: 0,
      skippedCount: 0,
      warnings: [],
      failures: [],
    };

    plan.issues.forEach((issue) => {
      if (issue.kind === 'source-snapshot-unreliable') {
        result.warnings.push(issue);
      } else {
        result.failures.push(issue);
        result.skippedCount += 1;
      }
    });

    let safetyData: Promise<[ISupportTeam[], ITeamMember[]]> | undefined;
    const getSafetyData = (): Promise<[ISupportTeam[], ITeamMember[]]> => {
      if (!safetyData) {
        safetyData = Promise.all([this.teamRepo.getAllTeams(), this.teamRepo.getAllMembers()]);
      }
      return safetyData;
    };

    for (const operation of plan.operations) {
      try {
        await this.applySynchronizationOperation(operation, result, getSafetyData);
      } catch (error) {
        result.failures.push({
          kind: 'persistence-failed',
          employeeId: this.getOperationEmployeeId(operation),
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return result;
  }

  private async applySynchronizationOperation(
    operation: TssEmployeeSyncOperation,
    result: {
      createdCount: number;
      updatedCount: number;
      deactivatedCount: number;
      skippedCount: number;
      warnings: ITssEmployeeSyncIssue[];
      failures: ITssEmployeeSyncIssue[];
    },
    getSafetyData: () => Promise<[ISupportTeam[], ITeamMember[]]>,
  ): Promise<void> {
    if (operation.kind === 'create') {
      await this.tssEmpRepo.add({
        employeeId: operation.source.employeeId,
        upn: operation.source.upn,
        displayName: operation.source.displayName,
        email: operation.source.email,
        jobTitle: operation.source.jobTitle,
        departmentId: operation.source.departmentId,
        departmentName: operation.source.departmentName,
        isTssAllocated: true,
        tssRole: TSS_ROLES.EMPLOYEE,
        status: 'Active',
        region: operation.source.region || 'Bắc',
      });
      result.createdCount += 1;
      return;
    }

    if (operation.kind === 'deactivate') {
      await this.deactivateForSynchronization(operation.target, {}, result, getSafetyData);
      return;
    }

    const updates = this.getSourceOwnedUpdates(operation.target, operation.source);
    const hasSourceUpdate = Object.keys(updates).length > 0;

    if (operation.deactivate && operation.target.status !== 'Inactive') {
      const wasDeactivated = await this.deactivateForSynchronization(
        operation.target,
        updates,
        result,
        getSafetyData,
      );
      if (wasDeactivated && hasSourceUpdate) result.updatedCount += 1;
      return;
    }

    if (hasSourceUpdate) {
      await this.tssEmpRepo.update(operation.target.id, updates);
      result.updatedCount += 1;
    }
  }

  private async deactivateForSynchronization(
    employee: ITssEmployee,
    sourceUpdates: Partial<ITssEmployee>,
    result: {
      createdCount: number;
      updatedCount: number;
      deactivatedCount: number;
      skippedCount: number;
      warnings: ITssEmployeeSyncIssue[];
      failures: ITssEmployeeSyncIssue[];
    },
    getSafetyData: () => Promise<[ISupportTeam[], ITeamMember[]]>,
  ): Promise<boolean> {
    if (employee.status === 'Inactive') {
      if (Object.keys(sourceUpdates).length > 0) {
        await this.tssEmpRepo.update(employee.id, sourceUpdates);
        result.updatedCount += 1;
      }
      return false;
    }

    const safety = await getSafetyData();
    const safetyCheck = DeactivationSafetyPolicy.canDeactivateEmployee(employee, safety[0], safety[1]);
    if (!safetyCheck.isValid) {
      if (Object.keys(sourceUpdates).length > 0) {
        await this.tssEmpRepo.update(employee.id, sourceUpdates);
        result.updatedCount += 1;
      }
      result.warnings.push({
        kind: 'deactivation-blocked',
        employeeId: employee.employeeId,
        message: safetyCheck.errorMessage,
      });
      return false;
    }

    await this.tssEmpRepo.update(employee.id, {
      ...sourceUpdates,
      status: 'Inactive',
      isTssAllocated: false,
    });
    result.deactivatedCount += 1;
    return true;
  }

  private getSourceOwnedUpdates(
    target: ITssEmployee,
    source: IHrmEmployeeSnapshot,
  ): Partial<ITssEmployee> {
    const updates: Partial<ITssEmployee> = {};
    if (target.displayName !== source.displayName) updates.displayName = source.displayName;
    if (normalizeEmployeeIdentity(target.email) !== normalizeEmployeeIdentity(source.email)) {
      updates.email = source.email;
      updates.upn = source.upn;
    }
    if (target.jobTitle !== source.jobTitle) updates.jobTitle = source.jobTitle;
    if (target.departmentId !== source.departmentId) {
      updates.departmentId = source.departmentId;
      updates.departmentName = source.departmentName;
    }
    if ((target.region || 'Bắc') !== (source.region || 'Bắc')) updates.region = source.region || 'Bắc';
    return updates;
  }

  private getOperationEmployeeId(operation: TssEmployeeSyncOperation): string {
    return operation.kind === 'create' ? operation.source.employeeId : operation.target.employeeId;
  }
~~~

The source and strict target snapshots are read before the loop, so either read failure rejects before any write. The loop is sequential to avoid throttling TestSite or TSS_Employees. Do not reuse allocateEmployee because it always forces Active and can overwrite a TSS role.

- [ ] **Step 4: Run the Service test and verify it passes**

Run:

~~~powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/services/SupportOrganizationService.test.ts
~~~

Expected: PASS, including existing service tests and the new full-sync tests.

- [ ] **Step 5: Verify authorization and partial-failure semantics**

Append these exact tests:

~~~typescript
  it('rejects before reading snapshots when employee synchronization is unauthorized', async () => {
    const deniedHrm = { getAllTssScopeEmployees: jest.fn() } as any;
    const deniedTss = { getAllForSynchronization: jest.fn() } as any;
    const deniedService = new SupportOrganizationService(
      deniedTss,
      {} as any,
      deniedHrm,
      { require: () => { throw new AdmAuthorizationError('adm.employee.sync'); } },
    );

    await expect(deniedService.synchronizeTssEmployees()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(deniedHrm.getAllTssScopeEmployees).not.toHaveBeenCalled();
    expect(deniedTss.getAllForSynchronization).not.toHaveBeenCalled();
  });

  it('records one persistence failure and continues with a later independent operation', async () => {
    jest.spyOn(hrmRepo, 'getAllTssScopeEmployees').mockResolvedValue([
      {
        employeeId: 'NV004', upn: 'user.test@ctin.vn', displayName: 'Bản ghi lỗi',
        email: 'user.test@ctin.vn', jobTitle: 'Kỹ sư', departmentId: 'TK',
        departmentName: 'Trung tâm TK', employmentStatus: 'Active', region: 'Bắc',
      },
      {
        employeeId: 'NV005', upn: 'tester.tk201@ctin.vn', displayName: 'Bản ghi thành công',
        email: 'tester.tk201@ctin.vn', jobTitle: 'Kỹ sư', departmentId: 'TK',
        departmentName: 'Trung tâm TK', employmentStatus: 'Active', region: 'Bắc',
      },
    ]);
    jest.spyOn(tssEmpRepo, 'add')
      .mockRejectedValueOnce(new Error('Write NV004 failed'))
      .mockImplementationOnce((employee) => TssEmployeeRepositoryMock.prototype.add.call(tssEmpRepo, employee));

    const result = await service.synchronizeTssEmployees();

    expect(result.failures).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'persistence-failed', employeeId: 'NV004' }),
    ]));
    expect((await tssEmpRepo.getAllForSynchronization()).some((employee) => employee.employeeId === 'NV005')).toBe(true);
  });
~~~

### Task 5: Surface synchronization state and results in TssEmployeeViewModel

**Files:**
- Modify: src/features/supportOrganization/ui/viewModels/TssEmployeeViewModel.ts:1-294
- Create: test/features/supportOrganization/ui/TssEmployeeFullSyncViewModel.test.ts

- [ ] **Step 1: Write the failing ViewModel state test**

Create test/features/supportOrganization/ui/TssEmployeeFullSyncViewModel.test.ts with:

~~~typescript
  it('tracks full synchronization, stores the result, and reloads employees', async () => {
    const synchronizationResult = {
      createdCount: 1,
      updatedCount: 2,
      deactivatedCount: 1,
      skippedCount: 0,
      warnings: [],
      failures: [],
    };
    const mockService = {
      synchronizeTssEmployees: jest.fn().mockResolvedValue(synchronizationResult),
      getAllTssEmployees: jest.fn().mockResolvedValue([]),
    } as any;
    const viewModel = new TssEmployeeViewModel(mockService);

    await viewModel.synchronizeTssEmployees();

    expect(mockService.synchronizeTssEmployees).toHaveBeenCalledTimes(1);
    expect(mockService.getAllTssEmployees).toHaveBeenCalledTimes(1);
    expect(viewModel.isSynchronizing).toBe(false);
    expect(viewModel.synchronizationResult).toEqual(synchronizationResult);
    expect(viewModel.synchronizationError).toBeUndefined();
  });

  it('prevents an overlapping synchronization and exposes a retryable error', async () => {
    let resolveSynchronization: ((value: unknown) => void) | undefined;
    const synchronization = new Promise((resolve) => { resolveSynchronization = resolve; });
    const mockService = {
      synchronizeTssEmployees: jest.fn().mockReturnValue(synchronization),
      getAllTssEmployees: jest.fn().mockResolvedValue([]),
    } as any;
    const viewModel = new TssEmployeeViewModel(mockService);

    const first = viewModel.synchronizeTssEmployees();
    await viewModel.synchronizeTssEmployees();
    expect(mockService.synchronizeTssEmployees).toHaveBeenCalledTimes(1);

    resolveSynchronization!({ createdCount: 0, updatedCount: 0, deactivatedCount: 0, skippedCount: 0, warnings: [], failures: [] });
    await first;
  });
~~~

- [ ] **Step 2: Run the ViewModel test and verify it fails**

Run:

~~~powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/ui/TssEmployeeFullSyncViewModel.test.ts
~~~

Expected: FAIL because synchronization state and command members do not exist.

- [ ] **Step 3: Add ViewModel state and command**

Add this type import:

~~~typescript
import type { ITssEmployeeSynchronizationResult } from '../../domain/models/TssEmployeeSynchronization';
~~~

Add these public fields next to isLoading:

~~~typescript
  public isSynchronizing: boolean = false;
  public synchronizationResult: ITssEmployeeSynchronizationResult | undefined = undefined;
  public synchronizationError: string | undefined = undefined;
~~~

Add these methods before toggleEmployeeStatus:

~~~typescript
  public async synchronizeTssEmployees(): Promise<void> {
    if (this.isSynchronizing) return;

    this.isSynchronizing = true;
    this.synchronizationResult = undefined;
    this.synchronizationError = undefined;
    try {
      this.synchronizationResult = await this.service.synchronizeTssEmployees();
      await this.loadEmployees();
    } catch (error) {
      this.synchronizationError = extractSharePointErrorMessage(error);
    } finally {
      this.isSynchronizing = false;
    }
  }

  public clearSynchronizationFeedback(): void {
    this.synchronizationResult = undefined;
    this.synchronizationError = undefined;
  }
~~~

Keep isSyncPanelOpen, searchHrm, allocateHrmEmployee, and bulkAllocateHrmEmployees untouched because SupportTeamMasterDetailPanel still uses HrmSyncPanel with this ViewModel.

- [ ] **Step 4: Run the ViewModel test and verify it passes**

Run:

~~~powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/ui/TssEmployeeFullSyncViewModel.test.ts
~~~

Expected: PASS for the new isolated full-sync ViewModel test.

The existing test/features/supportOrganization/ui/TssEmployeeViewModel.test.ts currently fails before execution with TS2339 because it calls the absent setRoleFilter method. Record that baseline failure; do not change it in this task because role filtering is outside this synchronization scope.

### Task 6: Replace the employee picker UI with confirmation, result, and retry

**Files:**
- Modify: src/features/supportOrganization/ui/components/TssEmployeeListPanel.tsx:1-491
- Modify: src/features/supportOrganization/pages/AdmHubPage.tsx:336-401
- Create: test/features/supportOrganization/ui/TssEmployeeListPanel.test.tsx

- [ ] **Step 1: Preserve the user worktree change before editing**

Run:

~~~powershell
git diff -- src/features/supportOrganization/ui/components/TssEmployeeListPanel.tsx
~~~

Expected: the existing text change to Đồng bộ and Sync icon is visible. Keep that change intact; only alter imports, props, handlers, feedback, and the old HrmSyncPanel render block.

- [ ] **Step 2: Write the failing component behavior test**

Create a focused react-test-renderer test. Mock the core field dialog and table shell so the test only verifies this component's contract:

~~~typescript
import * as React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { PrimaryButton } from '@fluentui/react';
import { TssEmployeeListPanel } from '../../../../src/features/supportOrganization/ui/components/TssEmployeeListPanel';
import { HrmSyncPanel } from '../../../../src/features/supportOrganization/ui/components/HrmSyncPanel';

jest.mock('../../../../src/core/hooks', () => ({ useIsMobile: () => false }));
jest.mock('../../../../src/core/ui/Toast', () => ({ useToast: () => ({ error: jest.fn() }) }));
jest.mock('../../../../src/core/ui', () => ({ DataTable: () => null }));
jest.mock('../../../../src/core/ui/fields', () => ({
  ConfirmDialog: ({ open, onConfirm }: any) => open
    ? React.createElement('button', { id: 'confirm-full-sync', onClick: onConfirm }, 'confirm')
    : null,
}));
jest.mock('../../../../src/features/supportOrganization/ui/components/TssEmployeeCardList', () => ({
  TssEmployeeCardList: () => null,
}));

describe('TssEmployeeListPanel', () => {
  it('opens confirmation and invokes full synchronization instead of rendering HrmSyncPanel', async () => {
    const viewModel = {
      employees: [],
      filteredEmployees: [],
      isLoading: false,
      isSynchronizing: false,
      searchQuery: '',
      statusFilter: 'ALL',
      togglingEmployeeId: null,
      synchronizationResult: undefined,
      synchronizationError: undefined,
      loadEmployees: jest.fn().mockResolvedValue(undefined),
      setSearchQuery: jest.fn(),
      setStatusFilter: jest.fn(),
      toggleEmployeeStatus: jest.fn().mockResolvedValue(undefined),
      synchronizeTssEmployees: jest.fn().mockResolvedValue(undefined),
      clearSynchronizationFeedback: jest.fn(),
    } as any;

    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(TssEmployeeListPanel, { viewModel }));
    });
    const syncButton = renderer!.root.findAllByType(PrimaryButton)
      .find((button) => button.props.text === 'Đồng bộ')!;

    act(() => syncButton.props.onClick());
    expect(renderer!.root.findByProps({ id: 'confirm-full-sync' })).toBeDefined();

    await act(async () => {
      renderer!.root.findByProps({ id: 'confirm-full-sync' }).props.onClick();
    });
    expect(viewModel.synchronizeTssEmployees).toHaveBeenCalledTimes(1);
    expect(renderer!.root.findAllByType(HrmSyncPanel)).toHaveLength(0);
  });
});
~~~

- [ ] **Step 3: Run the component test and verify it fails**

Run:

~~~powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/ui/TssEmployeeListPanel.test.tsx
~~~

Expected: FAIL because the page still opens the old panel and does not render ConfirmDialog.

- [ ] **Step 4: Implement confirmation and feedback with existing core UI**

In TssEmployeeListPanel.tsx:

1. Remove the HrmSyncPanel import and the onSuggestRbac and onOpenSyncPanel props. Add ConfirmDialog from @core/ui/fields and MessageBar plus MessageBarType from Fluent UI.
2. Add local state and handlers:

~~~typescript
  const [isSyncConfirmationOpen, setIsSyncConfirmationOpen] = React.useState(false);

  const handleOpenSyncConfirmation = (): void => {
    if (!viewModel.isSynchronizing) {
      setIsSyncConfirmationOpen(true);
    }
  };

  const handleConfirmSynchronization = async (): Promise<void> => {
    await viewModel.synchronizeTssEmployees();
    setIsSyncConfirmationOpen(false);
    forceUpdate();
  };

  const handleRetrySynchronization = (): void => {
    viewModel.clearSynchronizationFeedback();
    setIsSyncConfirmationOpen(true);
    forceUpdate();
  };
~~~

3. Point the existing Đồng bộ button at handleOpenSyncConfirmation. Keep text as Đồng bộ, icon Sync, and add:

~~~typescript
          ariaLabel="Đồng bộ toàn bộ nhân sự thuộc Trung tâm TK"
          disabled={viewModel.isSynchronizing}
          text={viewModel.isSynchronizing ? 'Đang đồng bộ...' : 'Đồng bộ'}
          iconProps={{
            iconName: 'Sync',
            className: viewModel.isSynchronizing ? 'tss-spin-icon' : undefined,
          }}
~~~

4. Render this feedback directly below the header and above the filter bar:

~~~typescript
      {viewModel.synchronizationError && (
        <MessageBar
          messageBarType={MessageBarType.error}
          onDismiss={() => {
            viewModel.clearSynchronizationFeedback();
            forceUpdate();
          }}
        >
          {viewModel.synchronizationError}
          <DefaultButton
            text="Thử lại"
            ariaLabel="Thử lại đồng bộ nhân sự"
            onClick={handleRetrySynchronization}
            style={{ marginLeft: '12px' }}
          />
        </MessageBar>
      )}

      {viewModel.synchronizationResult && (
        <MessageBar
          messageBarType={
            viewModel.synchronizationResult.failures.length > 0
              ? MessageBarType.warning
              : MessageBarType.success
          }
          onDismiss={() => {
            viewModel.clearSynchronizationFeedback();
            forceUpdate();
          }}
        >
          Đã tạo {viewModel.synchronizationResult.createdCount}, cập nhật {viewModel.synchronizationResult.updatedCount},
          chuyển ngừng hoạt động {viewModel.synchronizationResult.deactivatedCount}, bỏ qua {viewModel.synchronizationResult.skippedCount}.
          {viewModel.synchronizationResult.warnings.map((issue) => (
            <div key={issue.message}>{issue.message}</div>
          ))}
          {viewModel.synchronizationResult.failures.map((issue) => (
            <div key={issue.message}>{issue.message}</div>
          ))}
          {viewModel.synchronizationResult.failures.length > 0 && (
            <DefaultButton
              text="Thử lại"
              ariaLabel="Thử lại đồng bộ nhân sự"
              onClick={handleRetrySynchronization}
              style={{ marginLeft: '12px' }}
            />
          )}
        </MessageBar>
      )}
~~~

5. Replace the old HrmSyncPanel render block with:

~~~typescript
      <ConfirmDialog
        open={isSyncConfirmationOpen}
        title="Xác nhận đồng bộ nhân sự TSS"
        subText="Hệ thống sẽ đối soát toàn bộ nhân sự thuộc Trung tâm/đơn vị TK từ TestSite. Nhân sự nghỉ, tạm vắng hoặc rời phạm vi TK có thể được chuyển ngừng hoạt động."
        confirmLabel={viewModel.isSynchronizing ? 'Đang đồng bộ...' : 'Đồng bộ'}
        cancelLabel="Hủy bỏ"
        confirmDisabled={viewModel.isSynchronizing}
        cancelDisabled={viewModel.isSynchronizing}
        onConfirm={handleConfirmSynchronization}
        onCancel={() => setIsSyncConfirmationOpen(false)}
      />
~~~

In AdmHubPage.tsx, remove handleSuggestRbac and pass only viewModel to TssEmployeeListPanel. Do not change the separate SupportTeamMasterDetailPanel or its HrmSyncPanel.

- [ ] **Step 5: Run the component test and verify it passes**

Run:

~~~powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/ui/TssEmployeeListPanel.test.tsx
~~~

Expected: PASS. Clicking Đồng bộ reveals a confirmation; confirming invokes the full-sync ViewModel command; no picker is rendered by the employee page.

- [ ] **Step 6: Check responsive and accessible behavior**

At 375px, 1024px, and 1280px viewport widths, confirm the header, button, MessageBar text, retry control, and confirmation dialog remain visible and keyboard reachable. Confirm that the disabled button text communicates active work without relying on color.

### Task 7: Run focused verification, inspect scope, and hand off unstaged changes

**Files:**
- Verify all files listed in the file-structure table.

- [ ] **Step 1: Run every affected support-organization test together**

Run:

~~~powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/domain/policies/TssEmployeeSynchronizationPolicy.test.ts test/features/supportOrganization/repositories/SharePointHrmReadRepository.test.ts test/features/supportOrganization/repositories/SharePointTssEmployeeRepository.test.ts test/features/supportOrganization/services/SupportOrganizationService.test.ts test/features/supportOrganization/ui/TssEmployeeFullSyncViewModel.test.ts test/features/supportOrganization/ui/TssEmployeeListPanel.test.tsx test/features/supportOrganization/ui/SupportTeamMasterDetailPanel.test.ts
~~~

Expected: PASS. The known baseline failure in test/features/supportOrganization/ui/TssEmployeeViewModel.test.ts is intentionally excluded and must be reported separately without broad refactoring.

- [ ] **Step 2: Run the SPFx TypeScript bundle check**

Run:

~~~powershell
npx gulp bundle --ship
~~~

Expected: successful bundle with no TypeScript error.

- [ ] **Step 3: Perform the manual business-rule QA matrix**

Use mock data or a controlled TestSite list and verify each case:

1. Active source employee missing from TSS is created with Employee role and Active status.
2. Probation source employee missing from TSS is created Active.
3. Active source employee already Inactive in TSS stays Inactive and retains its TSS role.
4. OnLeave, Resigned, Retired, and out-of-TK existing employees are changed to Inactive when not a primary leader.
5. A primary leader requiring deactivation stays Active and appears in the warning result.
6. A missing code, missing email, duplicate source code, or duplicate target code is reported and does not produce an unsafe write.
7. A source snapshot read failure and a strict TSS snapshot read failure make no writes.
8. A later retry completes only work that still remains; no duplicate TSS row is created.

- [ ] **Step 4: Inspect the final diff and leave it unstaged**

Run:

~~~powershell
git diff --check
git status --short
git diff -- src/features/supportOrganization docs/superpowers
~~~

Expected: only the planned supportOrganization files, tests, design/plan documents, and the pre-existing user reporting changes appear. Do not run git add, git commit, git push, or alter unrelated dirty files.
