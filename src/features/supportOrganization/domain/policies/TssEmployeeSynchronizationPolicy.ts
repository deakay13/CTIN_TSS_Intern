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
    const seenSourceKeys = new Set<string>();
    const duplicateSourceKeys = new Set<string>();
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

      if (seenSourceKeys.has(key)) {
        sourceSnapshotHasIdentityError = true;
        duplicateSourceKeys.add(key);
        validSourceByKey.delete(key);
        issues.push({
          kind: 'duplicate-source',
          employeeId: source.employeeId,
          message: 'Mã nhân viên xuất hiện trùng trong snapshot HRM nên không được đồng bộ.',
        });
        return;
      }

      seenSourceKeys.add(key);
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
      if (ambiguousTargetKeys.has(key) || duplicateSourceKeys.has(key)) return;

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
