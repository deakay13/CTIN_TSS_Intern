import type { IOnCallRotation } from "@features/onCall/models/IOnCallRotation";
import type { IBusinessCalendar } from "@features/supportSla";
import type { IActorRef } from "@features/supportCore";
import { SUPPORT_REGIONS } from "@features/supportCore";
import type { ISupportAccess } from "@features/supportAccess";
import type { IAsset, ISupportCategory, ISupportProject } from "@features/supportCatalog";
import type { ISlaPolicy } from "@features/supportSla";

import MockSlaPolicyCatalog from "./MockSlaPolicyCatalog";
import MockSupportCatalog from "./MockSupportCatalog";
import type { IKeyValueStore } from "./MockJsonStore";

interface IRawSupportProject extends Omit<ISupportProject, "customerServiceStartAt" | "customerServiceEndAt" | "vendorServiceStartAt" | "vendorServiceEndAt"> {
  customerServiceStartAt: string;
  customerServiceEndAt: string;
  vendorServiceStartAt?: string;
  vendorServiceEndAt?: string;
}

interface IRawOnCallRotation extends Omit<IOnCallRotation, "startsAt" | "endsAt"> {
  startsAt: string;
  endsAt: string;
}

interface IRawCatalog {
  projects: readonly IRawSupportProject[];
  assets: readonly IAsset[];
  slaPolicies: readonly ISlaPolicy[];
  categories: readonly ISupportCategory[];
}

const catalog = require("./data/catalog.json") as IRawCatalog;
const onCallRotations = require("./data/onCallRotations.json") as readonly IRawOnCallRotation[];
const businessCalendars = require("./data/businessCalendars.json") as readonly IBusinessCalendar[];
const memoryStorage = new Map<string, string>();

const getMockStorage = (): IKeyValueStore => {
  if (typeof window === "undefined" || !window.localStorage) return memoryStorage;
  return {
    get: (key) => window.localStorage.getItem(key) || undefined,
    set: (key, value) => window.localStorage.setItem(key, value),
  };
};

const toSupportProject = (project: IRawSupportProject): ISupportProject => ({
  ...project,
  customerServiceStartAt: new Date(project.customerServiceStartAt),
  customerServiceEndAt: new Date(project.customerServiceEndAt),
  vendorServiceStartAt: project.vendorServiceStartAt ? new Date(project.vendorServiceStartAt) : undefined,
  vendorServiceEndAt: project.vendorServiceEndAt ? new Date(project.vendorServiceEndAt) : undefined,
});

const toOnCallRotation = (rotation: IRawOnCallRotation): IOnCallRotation => ({
  ...rotation,
  primary: { ...rotation.primary },
  backup: rotation.backup ? { ...rotation.backup } : undefined,
  startsAt: new Date(rotation.startsAt),
  endsAt: new Date(rotation.endsAt),
});

export const getMockSupportProjects = (): readonly ISupportProject[] => catalog.projects.map(toSupportProject);
export const getMockAssets = (): readonly IAsset[] => catalog.assets.map((asset) => ({ ...asset }));
export const getMockSlaPolicies = (): readonly ISlaPolicy[] => catalog.slaPolicies.map((policy) => ({ ...policy }));
export const createMockSlaPolicyCatalog = (): MockSlaPolicyCatalog =>
  new MockSlaPolicyCatalog(getMockStorage(), getMockSlaPolicies());
export const getMockSupportCategories = (): readonly ISupportCategory[] => catalog.categories.map((category) => ({ ...category }));
export const createMockSupportCatalog = (): MockSupportCatalog => new MockSupportCatalog(getMockStorage(), {
  projects: getMockSupportProjects(),
  assets: getMockAssets(),
  categories: getMockSupportCategories(),
});
export const getMockOnCallRotations = (): readonly IOnCallRotation[] => onCallRotations.map(toOnCallRotation);
export const getMockBusinessCalendars = (): readonly IBusinessCalendar[] => businessCalendars.map((calendar) => ({
  ...calendar,
  workingPeriods: calendar.workingPeriods.map((period) => ({ ...period })),
  holidays: calendar.holidays.map((holiday) => ({ ...holiday })),
}));

export const createMockSupportAccess = (actor: IActorRef): ISupportAccess => ({
  ...actor,
  isActive: true,
  roles: ["OperationsManager"],
  permittedRegions: SUPPORT_REGIONS,
  permittedSupportProjectIds: [],
  skillIds: [],
});
