import type {
  IStaffSkill,
  IStaffSkillDataSource,
  IStaffSkillDraft,
} from "@features/staffSkills";

import MockJsonStore, { type IKeyValueStore } from "./MockJsonStore";

interface IStaffSkillState {
  nextId: number;
  records: IStaffSkill[];
}

const STORAGE_KEY = "ctin-tss:mock-staff-skills:v1";
const seed = require("./data/staffSkills.json") as readonly IStaffSkill[];
const memoryStorage = new Map<string, string>();

const getDefaultStorage = (): IKeyValueStore => {
  if (typeof window === "undefined" || !window.localStorage) return memoryStorage;
  return {
    get: (key) => window.localStorage.getItem(key) || undefined,
    set: (key, value) => window.localStorage.setItem(key, value),
  };
};

const clone = (record: IStaffSkill): IStaffSkill => ({ ...record, regions: record.regions.slice() });

export default class MockStaffSkillDataSource implements IStaffSkillDataSource {
  private readonly store: MockJsonStore<IStaffSkillState>;

  public constructor(storage: IKeyValueStore = getDefaultStorage(), initialRecords: readonly IStaffSkill[] = seed) {
    this.store = new MockJsonStore(storage, STORAGE_KEY, () => ({
      records: initialRecords.map(clone),
      nextId: initialRecords.reduce((highest, record) => Math.max(highest, record.id), 0) + 1,
    }));
  }

  public async getAll(): Promise<readonly IStaffSkill[]> {
    return this.readState().records.map(clone).sort((left, right) => left.displayName.localeCompare(right.displayName));
  }

  public async save(draft: IStaffSkillDraft, id?: number): Promise<IStaffSkill> {
    const normalized = this.normalize(draft);
    const state = this.readState();
    const duplicate = state.records.some((record) =>
      record.id !== id &&
      record.email === normalized.email &&
      record.skillName.toLowerCase() === normalized.skillName.toLowerCase(),
    );
    if (duplicate) throw new Error("Nhân sự đã có kỹ năng này.");

    const saved: IStaffSkill = { ...normalized, id: id === undefined ? state.nextId++ : id };
    const index = state.records.findIndex((record) => record.id === saved.id);
    if (id !== undefined && index < 0) throw new Error("Không tìm thấy hồ sơ kỹ năng cần cập nhật.");
    if (index < 0) state.records.push(saved);
    else state.records[index] = saved;
    this.store.write(state);
    return clone(saved);
  }

  private normalize(draft: IStaffSkillDraft): IStaffSkillDraft {
    const email = draft.email.trim().toLowerCase();
    const displayName = draft.displayName.trim();
    const skillName = draft.skillName.trim();
    if (!email || !displayName || !skillName) throw new Error("Email, họ tên và kỹ năng là bắt buộc.");
    if (draft.regions.length === 0) throw new Error("Chọn ít nhất một vùng hỗ trợ.");
    return { ...draft, email, displayName, skillName, regions: draft.regions.slice() };
  }

  private readState(): IStaffSkillState {
    const state = this.store.read();
    if (!Number.isInteger(state.nextId) || !Array.isArray(state.records)) throw new Error("Mock staff-skill storage is invalid.");
    return state;
  }
}
