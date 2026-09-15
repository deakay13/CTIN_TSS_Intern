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
    const invalidSourceKeys = new Set<string>();
    const invalidSourceEmails = new Set<string>();
    let sourceSnapshotHasIdentityError = false;

    sourceEmployees.forEach((source) => {
      const key = normalizeEmployeeIdentity(source.employeeId);
      const email = normalizeEmployeeIdentity(source.email || source.upn);

      if (!key || !email) {
        sourceSnapshotHasIdentityError = true;
        if (key) invalidSourceKeys.add(key);
        if (email) invalidSourceEmails.add(email);
        const missingFields = [
          !key ? 'mã nhân viên' : '',
          !email ? 'email' : '',
        ].filter(Boolean).join(' và ');
        issues.push({
          kind: 'invalid-source',
          employeeId: source.employeeId || undefined,
          message: `Không thể đối soát ${source.displayName || 'nhân sự'}: thiếu ${missingFields} trong dữ liệu HRM.`,
        });
        return;
      }

      if (source.departmentResolution === 'Ambiguous') {
        issues.push({
          kind: 'ambiguous-source-department',
          employeeId: source.employeeId,
          message: `Không cập nhật phòng ban của ${source.displayName || source.employeeId}: ${source.departmentResolutionMessage || 'Hồ sơ HRM có nhiều phòng ban cùng cấp ưu tiên.'}`,
        });
      }

      if (seenSourceKeys.has(key)) {
        sourceSnapshotHasIdentityError = true;
        duplicateSourceKeys.add(key);
        validSourceByKey.delete(key);
        issues.push({
          kind: 'duplicate-source',
          employeeId: source.employeeId,
          message: 'Bỏ qua bản ghi HRM: Mã nhân viên xuất hiện trùng lặp nhiều lần trong nguồn dữ liệu.',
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

    // Fallback index: nếu HRM đổi mã nhân viên, thử đối soát theo email trước khi coi là người mới.
    const targetsByEmail = new Map<string, ITssEmployee[]>();
    targetByKey.forEach((target) => {
      const emailKey = normalizeEmployeeIdentity(target.email);
      if (!emailKey) return;
      const targets = targetsByEmail.get(emailKey) || [];
      targets.push(target);
      targetsByEmail.set(emailKey, targets);
    });

    const matchedTargetKeys = new Set<string>();
    const operations: TssEmployeeSyncOperation[] = [];
    validSourceByKey.forEach((source, key) => {
      if (ambiguousTargetKeys.has(key) || duplicateSourceKeys.has(key)) return;

      let target = targetByKey.get(key);

      if (!target) {
        const emailKey = normalizeEmployeeIdentity(source.email || source.upn);
        const emailCandidates = (targetsByEmail.get(emailKey) || []).filter(
          (candidate) => !matchedTargetKeys.has(normalizeEmployeeIdentity(candidate.employeeId)),
        );
        // Chỉ nhận fallback khi email chỉ khớp đúng một bản ghi TSS còn trống, tránh gán nhầm.
        if (emailCandidates.length === 1) {
          target = emailCandidates[0];
        }
      }

      if (!target) {
        if (isEligibleForCreation(source.employmentStatus)) {
          operations.push({ kind: 'create', source });
        }
        return;
      }

      matchedTargetKeys.add(normalizeEmployeeIdentity(target.employeeId));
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
        message: 'Dữ liệu nguồn HRM chưa đầy đủ hoặc bị trùng mã nhân viên. Hệ thống không tự động ngừng hoạt động nhân sự không đối soát được.',
      });
      targetByKey.forEach((target, key) => {
        if (matchedTargetKeys.has(key)) return;
        const targetEmail = normalizeEmployeeIdentity(target.email || target.upn);
        if (validSourceByKey.has(key)
          || invalidSourceKeys.has(key)
          || invalidSourceEmails.has(targetEmail)) {
          return;
        }
        issues.push({
          kind: 'source-snapshot-unreliable',
          employeeId: target.employeeId,
          message: `Giữ nguyên ${target.displayName}: không có trong danh sách HRM hợp lệ vì dữ liệu nguồn chưa đầy đủ hoặc bị trùng mã nhân viên.`,
        });
      });
    } else {
      targetByKey.forEach((target, key) => {
        if (matchedTargetKeys.has(key)) return;
        if (!validSourceByKey.has(key)) {
          operations.push({ kind: 'deactivate', target });
        }
      });
    }

    return { operations, issues };
  }
}
