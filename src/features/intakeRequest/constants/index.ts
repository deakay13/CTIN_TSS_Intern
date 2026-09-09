export const INTAKE_SYSTEM_CC_EMAIL = 'flow.erp@ctin.vn' as const;

export const INTAKE_PERMISSION_ACTION_CODES = {
  INTAKE_CREATE: 'intake.create',
  INTAKE_READ: 'intake.read',
  INTAKE_REVIEW: 'intake.review',
  INTAKE_CONFIRM: 'intake.confirm',
  INTAKE_CONVERT: 'intake.convert',
  INTAKE_REJECT: 'intake.reject',
  INTAKE_MARK_DUPLICATE: 'intake.mark_duplicate',
  INTAKE_ATTACHMENT_MANAGE: 'intake.attachment.manage',
  INTAKE_ACKNOWLEDGE: 'intake.acknowledge',
  INTAKE_RETRY: 'intake.retry',
} as const;

export type IntakePermissionActionCode = typeof INTAKE_PERMISSION_ACTION_CODES[keyof typeof INTAKE_PERMISSION_ACTION_CODES];

export const INTAKE_PERMISSION_ACTION_CODE_LIST: readonly IntakePermissionActionCode[] = Object.freeze(
  Object.keys(INTAKE_PERMISSION_ACTION_CODES).map((key) =>
    INTAKE_PERMISSION_ACTION_CODES[key as keyof typeof INTAKE_PERMISSION_ACTION_CODES],
  ),
);
