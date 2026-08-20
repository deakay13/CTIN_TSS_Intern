import type { ISupportCategory } from "../models/ISupportCategory";
import type { ISupportProject } from "../models/ISupportProject";

const normalizeIdentity = (value: unknown): string =>
  String(value === undefined || value === null ? "" : value)
    .trim()
    .toLowerCase();

/**
 * Resolves the customer reference stored on a project without guessing when
 * duplicate customer identities exist. The project data historically stores a
 * customer ID, code, or name in the same field.
 */
export const resolveProjectCustomer = (
  project: ISupportProject,
  categories: readonly ISupportCategory[],
): ISupportCategory | undefined => {
  const customerIdentity = normalizeIdentity(project.customerName);
  if (!customerIdentity) return undefined;

  const matches = categories.filter((category) =>
    [category.id, category.code, category.name].some(
      (candidate) => normalizeIdentity(candidate) === customerIdentity,
    ),
  );

  return matches.length === 1 ? matches[0] : undefined;
};

export const isProjectForCustomerCode = (
  project: ISupportProject,
  categories: readonly ISupportCategory[],
  customerCode: string,
): boolean => {
  const normalizedCustomerCode = normalizeIdentity(customerCode);
  if (!normalizedCustomerCode) return true;

  return normalizeIdentity(project.customerCode) === normalizedCustomerCode || (
    normalizeIdentity(resolveProjectCustomer(project, categories)?.code) ===
    normalizedCustomerCode
  );
};
