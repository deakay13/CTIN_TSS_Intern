import type { ITssEmployee } from './models';

export const normalizeEmployeeIdentity = (value?: string): string =>
  (value || '').trim().toLowerCase();

export const getEmployeeIdentityCandidates = (employee: Pick<ITssEmployee, 'employeeId' | 'email' | 'upn'>): string[] =>
  [employee.employeeId, employee.email, employee.upn]
    .map(normalizeEmployeeIdentity)
    .filter((identity, index, identities) => identity !== '' && identities.indexOf(identity) === index);

export const matchesTssEmployeeIdentity = (
  employee: Pick<ITssEmployee, 'employeeId' | 'email' | 'upn'>,
  candidate?: string,
): boolean => {
  const normalizedCandidate = normalizeEmployeeIdentity(candidate);
  return normalizedCandidate !== '' && getEmployeeIdentityCandidates(employee).includes(normalizedCandidate);
};
