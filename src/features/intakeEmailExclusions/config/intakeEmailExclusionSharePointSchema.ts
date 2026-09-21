export const INTAKE_EMAIL_EXCLUSION_LIST_TITLE = "TSS_IntakeEmailExclusions";

export const INTAKE_EMAIL_EXCLUSION_FIELDS = {
  id: "Id",
  value: "Title",
  matchType: "MatchType",
  isActive: "IsActive",
  note: "Note",
  normalizedKey: "NormalizedKey",
  created: "Created",
  author: "Author",
  modified: "Modified",
  editor: "Editor",
} as const;

export const INTAKE_EMAIL_EXCLUSION_SELECT_FIELDS = [
  INTAKE_EMAIL_EXCLUSION_FIELDS.id,
  INTAKE_EMAIL_EXCLUSION_FIELDS.value,
  INTAKE_EMAIL_EXCLUSION_FIELDS.matchType,
  INTAKE_EMAIL_EXCLUSION_FIELDS.isActive,
  INTAKE_EMAIL_EXCLUSION_FIELDS.note,
  INTAKE_EMAIL_EXCLUSION_FIELDS.normalizedKey,
  INTAKE_EMAIL_EXCLUSION_FIELDS.created,
  `${INTAKE_EMAIL_EXCLUSION_FIELDS.author}/Title`,
  INTAKE_EMAIL_EXCLUSION_FIELDS.modified,
  `${INTAKE_EMAIL_EXCLUSION_FIELDS.editor}/Title`,
] as const;

export const INTAKE_EMAIL_EXCLUSION_EXPAND_FIELDS = [
  INTAKE_EMAIL_EXCLUSION_FIELDS.author,
  INTAKE_EMAIL_EXCLUSION_FIELDS.editor,
] as const;
