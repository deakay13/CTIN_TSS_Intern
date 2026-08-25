import type {
  IEmployeeCapability,
  IEmployeeCapabilityDraft,
  IEmployeeCapabilityMutableFields,
  IEmployeeCapabilitySnapshot,
} from "../domain/models/EmployeeCapability";

export interface IEmployeeCapabilityRepository {
  getSnapshot(): Promise<IEmployeeCapabilitySnapshot>;
  getByCapabilityKey(capabilityKey: string): Promise<IEmployeeCapability | undefined>;
  create(draft: IEmployeeCapabilityDraft, capabilityKey: string): Promise<IEmployeeCapability>;
  update(id: number, updates: IEmployeeCapabilityMutableFields): Promise<IEmployeeCapability>;
}
