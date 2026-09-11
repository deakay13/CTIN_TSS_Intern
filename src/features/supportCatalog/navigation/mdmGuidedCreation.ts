import {
  buildAssetsPath,
  buildProjectsByCustomerPath,
  buildProjectsPath,
} from "./mdmNavigation";

export const MDM_GUIDED_CREATION_STATE_KEY =
  "mdmGuidedCreationIntent" as const;

export interface ICreateDeviceForCustomerIntent {
  readonly kind: "createDeviceForCustomer";
  readonly customerCode: string;
}

export interface ICreateProjectForCustomerIntent {
  readonly kind: "createProjectForCustomer";
  readonly customerCode: string;
}

export interface ICreateProjectForCustomerAndDeviceIntent {
  readonly kind: "createProjectForCustomerAndDevice";
  readonly customerCode: string;
  readonly deviceId: number;
}

export interface ICreateProjectForDeviceIntent {
  readonly kind: "createProjectForDevice";
  readonly deviceId: number;
}

export type MdmGuidedCreationIntent =
  | ICreateDeviceForCustomerIntent
  | ICreateProjectForCustomerIntent
  | ICreateProjectForCustomerAndDeviceIntent
  | ICreateProjectForDeviceIntent;

export interface IMdmGuidedNavigationTarget {
  readonly path: string;
  readonly state: {
    readonly mdmGuidedCreationIntent: MdmGuidedCreationIntent;
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isPositiveId = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value > 0 &&
  value <= 2147483647;

export const buildCreateDeviceForCustomerNavigation = (
  customerCode: string,
): IMdmGuidedNavigationTarget | undefined => {
  const normalized = customerCode.trim();
  if (!normalized) return undefined;

  return {
    path: buildAssetsPath(),
    state: {
      [MDM_GUIDED_CREATION_STATE_KEY]: {
        kind: "createDeviceForCustomer",
        customerCode: normalized,
      },
    },
  };
};

export const buildCreateProjectForCustomerAndDeviceNavigation = (
  customerCode: string,
  deviceId: number,
): IMdmGuidedNavigationTarget | undefined => {
  const normalizedCustomerCode = customerCode.trim();
  if (!normalizedCustomerCode || !isPositiveId(deviceId)) return undefined;

  return {
    path: buildProjectsByCustomerPath(normalizedCustomerCode),
    state: {
      [MDM_GUIDED_CREATION_STATE_KEY]: {
        kind: "createProjectForCustomerAndDevice",
        customerCode: normalizedCustomerCode,
        deviceId,
      },
    },
  };
};

export const buildCreateProjectForCustomerNavigation = (
  customerCode: string,
): IMdmGuidedNavigationTarget | undefined => {
  const normalizedCustomerCode = customerCode.trim();
  if (!normalizedCustomerCode) return undefined;

  return {
    path: buildProjectsByCustomerPath(normalizedCustomerCode),
    state: {
      [MDM_GUIDED_CREATION_STATE_KEY]: {
        kind: "createProjectForCustomer",
        customerCode: normalizedCustomerCode,
      },
    },
  };
};

export const buildCreateProjectForDeviceNavigation = (
  deviceId: number,
): IMdmGuidedNavigationTarget | undefined => {
  if (!isPositiveId(deviceId)) return undefined;

  return {
    path: buildProjectsPath(),
    state: {
      [MDM_GUIDED_CREATION_STATE_KEY]: {
        kind: "createProjectForDevice",
        deviceId,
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

  if (raw.kind === "createDeviceForCustomer") {
    const customerCode =
      typeof raw.customerCode === "string" ? raw.customerCode.trim() : "";
    return customerCode
      ? { kind: "createDeviceForCustomer", customerCode }
      : undefined;
  }

  if (raw.kind === "createProjectForCustomerAndDevice") {
    const customerCode =
      typeof raw.customerCode === "string" ? raw.customerCode.trim() : "";
    if (customerCode && isPositiveId(raw.deviceId)) {
      return {
        kind: "createProjectForCustomerAndDevice",
        customerCode,
        deviceId: raw.deviceId,
      };
    }
  }

  if (raw.kind === "createProjectForCustomer") {
    const customerCode =
      typeof raw.customerCode === "string" ? raw.customerCode.trim() : "";
    return customerCode
      ? { kind: "createProjectForCustomer", customerCode }
      : undefined;
  }

  if (raw.kind === "createProjectForDevice" && isPositiveId(raw.deviceId)) {
    return { kind: "createProjectForDevice", deviceId: raw.deviceId };
  }

  return undefined;
};

export const removeMdmGuidedCreationState = (state: unknown): unknown => {
  if (!isRecord(state)) return undefined;
  const next = { ...state };
  delete next[MDM_GUIDED_CREATION_STATE_KEY];
  return Object.keys(next).length ? next : undefined;
};
