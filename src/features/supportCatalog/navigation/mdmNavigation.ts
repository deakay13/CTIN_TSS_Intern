import {
  MDM_ROUTE_MODULE,
  type MdmRouteKey,
} from "@core/config/tssRoutes/modules/mdmRoutes";

export const MDM_CONTEXT_PARAMS = {
  customerCode: "customerCode",
  projectId: "projectId",
  deviceId: "deviceId",
} as const;

export type MdmContextParam =
  typeof MDM_CONTEXT_PARAMS[keyof typeof MDM_CONTEXT_PARAMS];

export interface IMdmListContextFilter {
  readonly customerCode?: string;
  readonly projectId?: number;
  readonly deviceId?: number;
  readonly invalid?: boolean;
}

export interface IParsedMdmContextQuery {
  readonly customerCode?: string;
  readonly projectId?: number;
  readonly deviceId?: number;
  readonly invalidCustomerCode: boolean;
  readonly invalidProjectId: boolean;
  readonly invalidDeviceId: boolean;
}

const getRoutePath = (key: MdmRouteKey): string => {
  const route = MDM_ROUTE_MODULE.routes.find((candidate) => candidate.key === key);
  if (!route) throw new Error(`Không tìm thấy route MDM '${key}'.`);
  return route.path;
};

const normalizeCustomerCode = (value: string): string => value.trim();

const normalizeProjectId = (value: number): number | undefined =>
  Number.isInteger(value) && value > 0 && value <= 2147483647
    ? value
    : undefined;

const appendQuery = (
  path: string,
  key: MdmContextParam,
  value: string,
): string => {
  if (!value) return path;
  const params = new URLSearchParams();
  params.set(key, value);
  return `${path}?${params.toString()}`;
};

export const buildProjectsByCustomerPath = (customerCode: string): string =>
  appendQuery(
    getRoutePath("supportProjects"),
    MDM_CONTEXT_PARAMS.customerCode,
    normalizeCustomerCode(customerCode),
  );

export const buildCustomerPath = (customerCode: string): string =>
  appendQuery(
    getRoutePath("supportCategories"),
    MDM_CONTEXT_PARAMS.customerCode,
    normalizeCustomerCode(customerCode),
  );

export const buildAssetsByProjectPath = (projectId: number): string => {
  const normalized = normalizeProjectId(projectId);
  return normalized
    ? appendQuery(
        getRoutePath("assets"),
        MDM_CONTEXT_PARAMS.projectId,
        String(normalized),
      )
    : getRoutePath("assets");
};

export const buildAssetsPath = (): string => getRoutePath("assets");

export const buildProjectsPath = (): string => getRoutePath("supportProjects");

export const buildProjectPath = (projectId: number): string => {
  const normalized = normalizeProjectId(projectId);
  return normalized
    ? appendQuery(
        getRoutePath("supportProjects"),
        MDM_CONTEXT_PARAMS.projectId,
        String(normalized),
      )
    : getRoutePath("supportProjects");
};

export const buildProjectsByDevicePath = (deviceId: number): string => {
  const normalized = normalizeProjectId(deviceId);
  return normalized
    ? appendQuery(
        getRoutePath("supportProjects"),
        MDM_CONTEXT_PARAMS.deviceId,
        String(normalized),
      )
    : getRoutePath("supportProjects");
};

export const parseMdmContextQuery = (
  search: string,
): IParsedMdmContextQuery => {
  const params = new URLSearchParams(search);
  const hasCustomerCode = params.has(MDM_CONTEXT_PARAMS.customerCode);
  const rawCustomerCode = params.get(MDM_CONTEXT_PARAMS.customerCode) || "";
  const customerCode = normalizeCustomerCode(rawCustomerCode) || undefined;

  const hasProjectId = params.has(MDM_CONTEXT_PARAMS.projectId);
  const rawProjectId = (params.get(MDM_CONTEXT_PARAMS.projectId) || "").trim();
  const numericProjectId = /^[1-9]\d*$/.test(rawProjectId)
    ? Number(rawProjectId)
    : 0;
  const projectId = normalizeProjectId(numericProjectId);

  const hasDeviceId = params.has(MDM_CONTEXT_PARAMS.deviceId);
  const rawDeviceId = (params.get(MDM_CONTEXT_PARAMS.deviceId) || "").trim();
  const numericDeviceId = /^[1-9]\d*$/.test(rawDeviceId)
    ? Number(rawDeviceId)
    : 0;
  const deviceId = normalizeProjectId(numericDeviceId);

  return {
    customerCode,
    projectId,
    deviceId,
    invalidCustomerCode: hasCustomerCode && !customerCode,
    invalidProjectId: hasProjectId && !projectId,
    invalidDeviceId: hasDeviceId && !deviceId,
  };
};

export const removeMdmContextParams = (
  search: string,
  ownedParams: readonly MdmContextParam[],
): string => {
  const params = new URLSearchParams(search);
  ownedParams.forEach((param) => params.delete(param));
  const next = params.toString();
  return next ? `?${next}` : "";
};
