import {
  buildAssetsByProjectPath,
  buildProjectsByCustomerPath,
} from "./mdmNavigation";

export const MDM_GUIDED_CREATION_STATE_KEY =
  "mdmGuidedCreationIntent" as const;

export interface ICreateProjectForCustomerIntent {
  readonly kind: "createProjectForCustomer";
  readonly customerCode: string;
}

export interface ICreateDeviceForProjectIntent {
  readonly kind: "createDeviceForProject";
  readonly projectId: number;
}

export type MdmGuidedCreationIntent =
  | ICreateProjectForCustomerIntent
  | ICreateDeviceForProjectIntent;

export interface IMdmGuidedNavigationTarget {
  readonly path: string;
  readonly state: {
    readonly mdmGuidedCreationIntent: MdmGuidedCreationIntent;
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isPositiveProjectId = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value > 0 &&
  value <= 2147483647;

export const buildCreateProjectForCustomerNavigation = (
  customerCode: string,
): IMdmGuidedNavigationTarget | undefined => {
  const normalized = customerCode.trim();
  if (!normalized) return undefined;

  return {
    path: buildProjectsByCustomerPath(normalized),
    state: {
      [MDM_GUIDED_CREATION_STATE_KEY]: {
        kind: "createProjectForCustomer",
        customerCode: normalized,
      },
    },
  };
};

export const buildCreateDeviceForProjectNavigation = (
  projectId: number,
): IMdmGuidedNavigationTarget | undefined => {
  if (!isPositiveProjectId(projectId)) return undefined;

  return {
    path: buildAssetsByProjectPath(projectId),
    state: {
      [MDM_GUIDED_CREATION_STATE_KEY]: {
        kind: "createDeviceForProject",
        projectId,
      },
    },
  };
};

export const hasMdmGuidedCreationState = (state: unknown): boolean =>
  isRecord(state) && MDM_GUIDED_CREATION_STATE_KEY in state;

export const parseMdmGuidedCreationIntent = (
  state: unknown,
): MdmGuidedCreationIntent | undefined => {
  if (!isRecord(state)) return undefined;
  const raw = state[MDM_GUIDED_CREATION_STATE_KEY];
  if (!isRecord(raw)) return undefined;

  if (raw.kind === "createProjectForCustomer") {
    const customerCode =
      typeof raw.customerCode === "string" ? raw.customerCode.trim() : "";
    return customerCode
      ? { kind: "createProjectForCustomer", customerCode }
      : undefined;
  }

  if (raw.kind === "createDeviceForProject" && isPositiveProjectId(raw.projectId)) {
    return { kind: "createDeviceForProject", projectId: raw.projectId };
  }

  return undefined;
};

export const removeMdmGuidedCreationState = (state: unknown): unknown => {
  if (!isRecord(state)) return undefined;
  const next = { ...state };
  delete next[MDM_GUIDED_CREATION_STATE_KEY];
  return Object.keys(next).length ? next : undefined;
};
