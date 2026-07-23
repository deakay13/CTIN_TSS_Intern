import type {
  IHrmCenterEmployee,
  IHrmDirectorySynchronizationResult,
  ISupportOrganizationRepository,
  ISupportStaff,
  ISupportStaffDraft,
  ISupportStaffPersistenceDraft,
} from "@features/supportOrganization";

import MockJsonStore, { type IKeyValueStore } from "./MockJsonStore";

interface IStoredHrmEmployee extends Omit<IHrmCenterEmployee, "lastSyncedAt"> {
  lastSyncedAt: string;
}

interface IStoredSupportStaff extends Omit<ISupportStaff, "effectiveFrom" | "effectiveTo" | "configuredAt"> {
  effectiveFrom: string;
  effectiveTo?: string;
  configuredAt: string;
}

interface IMockSupportOrganizationState {
  nextStaffId: number;
  directory: IStoredHrmEmployee[];
  staff: IStoredSupportStaff[];
}

interface IMockSupportOrganizationSeed {
  directory: readonly IStoredHrmEmployee[];
  staff: readonly IStoredSupportStaff[];
}

const STORAGE_KEY = "ctin-tss:mock-support-organization:v1";
const seed = require("./data/supportOrganization.json") as IMockSupportOrganizationSeed;
const memoryStorage = new Map<string, string>();

const getDefaultStorage = (): IKeyValueStore => {
  if (typeof window === "undefined" || !window.localStorage) return memoryStorage;
  return {
    get: (key) => window.localStorage.getItem(key) || undefined,
    set: (key, value) => window.localStorage.setItem(key, value),
  };
};

const toStoredDirectory = (employee: IHrmCenterEmployee): IStoredHrmEmployee => ({
  ...employee,
  departments: employee.departments.map((department) => ({ ...department })),
  membershipTypes: employee.membershipTypes.slice(),
  lastSyncedAt: employee.lastSyncedAt.toISOString(),
});
const fromStoredDirectory = (employee: IStoredHrmEmployee): IHrmCenterEmployee => ({
  ...employee,
  departments: employee.departments.map((department) => ({ ...department })),
  membershipTypes: employee.membershipTypes.slice(),
  lastSyncedAt: new Date(employee.lastSyncedAt),
});
const toStoredStaff = (staff: ISupportStaff): IStoredSupportStaff => ({
  ...staff,
  supportedRegions: staff.supportedRegions.slice(),
  effectiveFrom: staff.effectiveFrom.toISOString(),
  effectiveTo: staff.effectiveTo?.toISOString(),
  configuredAt: staff.configuredAt.toISOString(),
});
const fromStoredStaff = (staff: IStoredSupportStaff): ISupportStaff => ({
  ...staff,
  supportedRegions: staff.supportedRegions.slice(),
  effectiveFrom: new Date(staff.effectiveFrom),
  effectiveTo: staff.effectiveTo ? new Date(staff.effectiveTo) : undefined,
  configuredAt: new Date(staff.configuredAt),
});

export default class MockSupportOrganizationDataSource implements ISupportOrganizationRepository {
  private readonly store: MockJsonStore<IMockSupportOrganizationState>;

  public constructor(
    storage: IKeyValueStore = getDefaultStorage(),
    directory: readonly IHrmCenterEmployee[] = seed.directory.map(fromStoredDirectory),
    staff: readonly ISupportStaff[] = seed.staff.map(fromStoredStaff),
  ) {
    this.store = new MockJsonStore(storage, STORAGE_KEY, () => ({
      nextStaffId: staff.reduce((highest, record) => Math.max(highest, record.id), 0) + 1,
      directory: directory.map(toStoredDirectory),
      staff: staff.map(toStoredStaff),
    }));
  }

  public async getDirectory(): Promise<readonly IHrmCenterEmployee[]> {
    return this.readState().directory.map(fromStoredDirectory).sort((left, right) => left.displayName.localeCompare(right.displayName));
  }

  public async synchronizeDirectory(): Promise<IHrmDirectorySynchronizationResult> {
    const synchronizedEmployees = await this.getDirectory();
    return { synchronizedEmployees, removedEmployeeKeys: [] };
  }

  public async getStaff(): Promise<readonly ISupportStaff[]> {
    return this.readState().staff.map(fromStoredStaff).sort((left, right) => left.displayNameSnapshot.localeCompare(right.displayNameSnapshot));
  }

  public async saveStaff(
    draft: ISupportStaffPersistenceDraft,
    id?: number,
  ): Promise<ISupportStaff> {
    const state = this.readState();
    const existing = id === undefined ? undefined : state.staff.find((record) => record.id === id);
    if (id !== undefined && !existing) throw new Error("Support staff record was not found.");
    const duplicate = state.staff.some((record) => record.id !== id && record.employeeKey === draft.employeeKey);
    if (duplicate) throw new Error("Employee already participates in technical support.");
    const saved: ISupportStaff = { ...draft, id: id === undefined ? state.nextStaffId++ : id };
    const index = state.staff.findIndex((record) => record.id === saved.id);
    if (index < 0) state.staff.push(toStoredStaff(saved));
    else state.staff[index] = toStoredStaff(saved);
    this.store.write(state);
    return fromStoredStaff(toStoredStaff(saved));
  }

  private readState(): IMockSupportOrganizationState {
    const state = this.store.read();
    if (!Number.isInteger(state.nextStaffId) || !Array.isArray(state.directory) || !Array.isArray(state.staff)) {
      throw new Error("Mock support organization storage is invalid.");
    }
    return state;
  }
}
