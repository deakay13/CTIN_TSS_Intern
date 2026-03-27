import type { IProjectCodeFormState } from "../viewmodels/form/useProjectCodeFormVM";

/**
 * Determine if a form field should be locked based on the item's status.
 */
export const isFieldLocked = (
  field: keyof IProjectCodeFormState,
  existingStatus?: string,
): boolean => {
  if (existingStatus === "Approved") {
    // Approved items: lock investor + typeOfBusiness (only allowed to edit projectName, budget, description, procurementMethod)
    return field === "investor" || field === "typeOfBusiness";
  }
  return false;
};
