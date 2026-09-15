import type { IHrmEmployeeSnapshot } from './HrmEmployee';
import type { ITssEmployee } from './TssEmployee';

export type TssEmployeeSyncIssueKind =
  | 'invalid-source'
  | 'duplicate-source'
  | 'invalid-target'
  | 'duplicate-target'
  | 'ambiguous-source-department'
  | 'source-snapshot-unreliable'
  | 'deactivation-blocked'
  | 'persistence-failed'
  | 'deactivation-success';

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
  infos: readonly ITssEmployeeSyncIssue[];
}
