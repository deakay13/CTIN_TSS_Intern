import type { IProject } from "../models/IProject";

type ProjectCodeFields = Pick<IProject, "internalCode" | "projectCode" | "syncReference">;

function normalizeText(value?: string): string | undefined {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

export function getProjectPrimaryCode(
  project: Pick<ProjectCodeFields, "internalCode" | "projectCode">,
): string | undefined {
  return normalizeText(project.projectCode) || normalizeText(project.internalCode);
}

export function getProjectSecondaryCode(
  project: Pick<ProjectCodeFields, "internalCode" | "projectCode">,
): string | undefined {
  const primaryCode = getProjectPrimaryCode(project);
  const internalCode = normalizeText(project.internalCode);
  const projectCode = normalizeText(project.projectCode);

  if (!primaryCode) return undefined;

  if (primaryCode === projectCode && internalCode && internalCode !== primaryCode) {
    return internalCode;
  }

  if (primaryCode === internalCode && projectCode && projectCode !== primaryCode) {
    return projectCode;
  }

  return undefined;
}

export function getProjectCodeSummary(
  project: Pick<ProjectCodeFields, "internalCode" | "projectCode">,
): string | undefined {
  const primaryCode = getProjectPrimaryCode(project);
  const secondaryCode = getProjectSecondaryCode(project);
  const parts = [primaryCode, secondaryCode].filter(Boolean);

  return parts.length > 0 ? parts.join(" / ") : undefined;
}

export function getProjectTrackingToken(
  project: Pick<ProjectCodeFields, "syncReference" | "projectCode">,
): string | undefined {
  return normalizeText(project.syncReference) || normalizeText(project.projectCode);
}
