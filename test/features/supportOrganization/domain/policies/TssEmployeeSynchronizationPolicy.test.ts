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
      [
        source(),
        source({
          employeeId: 'NV101',
          email: 'nv101@ctin.vn',
          upn: 'nv101@ctin.vn',
          employmentStatus: 'Probation',
        }),
      ],
      [],
    );

    expect(plan.operations.map((operation) => operation.kind)).toEqual(['create', 'create']);
  });

  it('updates an existing manually Inactive employee without scheduling reactivation', () => {
    const plan = TssEmployeeSynchronizationPolicy.buildPlan(
      [source()],
      [target({ status: 'Inactive', isTssAllocated: false })],
    );

    expect(plan.operations).toEqual([
      expect.objectContaining({ kind: 'update', deactivate: false }),
    ]);
  });

  it('reports an ambiguous source department as a warning without dropping the employee operation', () => {
    const plan = TssEmployeeSynchronizationPolicy.buildPlan(
      [source({
        departmentResolution: 'Ambiguous',
        departmentResolutionMessage: 'Có nhiều phòng ban cấp 3 trên hồ sơ HRM: TK-03, TK-04.',
      })],
      [target()],
    );

    expect(plan.operations).toEqual([
      expect.objectContaining({ kind: 'update', deactivate: false }),
    ]);
    expect(plan.issues).toEqual([
      expect.objectContaining({
        kind: 'ambiguous-source-department',
        employeeId: 'NV100',
        message: 'Không cập nhật phòng ban của Nguyễn Văn Một Trăm: Có nhiều phòng ban cấp 3 trên hồ sơ HRM: TK-03, TK-04.',
      }),
    ]);
  });

  it('schedules deactivation for an existing OnLeave employee and an employee absent from a reliable source', () => {
    const plan = TssEmployeeSynchronizationPolicy.buildPlan(
      [source({ employmentStatus: 'OnLeave' })],
      [
        target(),
        target({
          id: '101',
          employeeId: 'NV101',
          email: 'nv101@ctin.vn',
          upn: 'nv101@ctin.vn',
        }),
      ],
    );

    expect(plan.operations).toEqual(expect.arrayContaining([
      expect.objectContaining({
        kind: 'update',
        deactivate: true,
        target: expect.objectContaining({ id: '100' }),
      }),
      expect.objectContaining({
        kind: 'deactivate',
        target: expect.objectContaining({ id: '101' }),
      }),
    ]));
  });

  it('does not schedule absent-source deactivations when source identity errors make the snapshot unreliable', () => {
    const plan = TssEmployeeSynchronizationPolicy.buildPlan(
      [source({ employeeId: '', email: '', upn: '', displayName: 'Tester 02' })],
      [target({ employeeId: 'C10802', displayName: 'Nguyễn Bá Đức' })],
    );

    expect(plan.operations).toEqual([]);
    expect(plan.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({
        kind: 'invalid-source',
        message: 'Không thể đối soát Tester 02: thiếu mã nhân viên và email trong dữ liệu HRM.',
      }),
      expect.objectContaining({
        kind: 'source-snapshot-unreliable',
        employeeId: 'C10802',
        message: 'Giữ nguyên Nguyễn Bá Đức: không có trong danh sách HRM hợp lệ vì dữ liệu nguồn chưa đầy đủ hoặc bị trùng mã nhân viên.',
      }),
    ]));
  });

  it('matches an existing TSS employee by email when HRM reports a changed employee code', () => {
    const plan = TssEmployeeSynchronizationPolicy.buildPlan(
      [source({ employeeId: 'C09090' })],
      [target({ employeeId: 'NV005' })],
    );

    expect(plan.operations).toEqual([
      expect.objectContaining({
        kind: 'update',
        deactivate: false,
        source: expect.objectContaining({ employeeId: 'C09090' }),
        target: expect.objectContaining({ id: '100', employeeId: 'NV005' }),
      }),
    ]);
  });

  it('does not fall back to email when it matches more than one TSS employee', () => {
    const plan = TssEmployeeSynchronizationPolicy.buildPlan(
      [source({ employeeId: 'C09090' })],
      [
        target({ employeeId: 'NV005' }),
        target({ id: '101', employeeId: 'NV006' }),
      ],
    );

    // Email trùng trên 2 bản ghi TSS -> không đủ tin cậy để suy luận là cùng một người,
    // nên tạo mới theo mã HRM và để 2 bản ghi cũ đi theo nhánh xử lý "vắng mặt trong HRM" như bình thường.
    expect(plan.operations).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'create', source: expect.objectContaining({ employeeId: 'C09090' }) }),
      expect.objectContaining({ kind: 'deactivate', target: expect.objectContaining({ employeeId: 'NV005' }) }),
      expect.objectContaining({ kind: 'deactivate', target: expect.objectContaining({ employeeId: 'NV006' }) }),
    ]));
    expect(plan.operations).toHaveLength(3);
  });

  it('skips a source record with a duplicate source or duplicate TSS employee key', () => {
    const duplicateSource = TssEmployeeSynchronizationPolicy.buildPlan([source(), source()], []);
    const duplicateTarget = TssEmployeeSynchronizationPolicy.buildPlan(
      [source()],
      [target(), target({ id: '101' })],
    );

    expect(duplicateSource.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: 'duplicate-source' })]),
    );
    expect(duplicateSource.operations).toEqual([]);
    expect(duplicateTarget.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: 'duplicate-target' })]),
    );
    expect(duplicateTarget.operations).toEqual([]);
  });
});
