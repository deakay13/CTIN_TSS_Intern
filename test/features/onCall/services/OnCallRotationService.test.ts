import type { ISupportAccess } from "@features/supportAccess";
import type { IOnCallRotation } from "@features/onCall/models/IOnCallRotation";
import OnCallRotationService, {
  type IOnCallRotationRepository,
} from "@features/onCall/services/OnCallRotationService";

const manager: ISupportAccess = {
  email: "ops@ctin.vn",
  displayName: "Operations manager",
  isActive: true,
  roles: ["OperationsManager"],
  permittedRegions: ["North", "Central", "South"],
  permittedSupportProjectIds: [],
  skillIds: [],
};

const northRotation: IOnCallRotation = {
  id: 1,
  region: "North",
  startsAt: new Date("2026-08-01T00:00:00.000Z"),
  endsAt: new Date("2026-08-08T00:00:00.000Z"),
  primary: { email: "north.primary@example.test", displayName: "North primary" },
};

class FakeRotations implements IOnCallRotationRepository {
  public readonly items: IOnCallRotation[];

  public constructor(items: readonly IOnCallRotation[]) { this.items = [...items]; }
  public async getAll(): Promise<readonly IOnCallRotation[]> { return this.items; }
  public async getById(id: number): Promise<IOnCallRotation | undefined> { return this.items.find((item) => item.id === id); }
  public async findCoverage(): Promise<readonly IOnCallRotation[]> { return this.items; }
  public async create(input: Omit<IOnCallRotation, "id">): Promise<IOnCallRotation> {
    const created = { ...input, id: this.items.length + 1 };
    this.items.push(created);
    return created;
  }
  public async replace(rotation: IOnCallRotation): Promise<IOnCallRotation> {
    const index = this.items.findIndex((item) => item.id === rotation.id);
    this.items[index] = rotation;
    return rotation;
  }
}

describe("OnCallRotationService", () => {
  it("rejects a rotation that overlaps coverage in the same region", async () => {
    const service = new OnCallRotationService(new FakeRotations([northRotation]));
    await expect(service.save({ actor: manager, rotation: {
      region: "North", startsAt: new Date("2026-08-07T00:00:00.000Z"), endsAt: new Date("2026-08-14T00:00:00.000Z"),
      primary: { email: "other@example.test", displayName: "Other engineer" },
    } })).rejects.toThrow("overlaps existing coverage");
  });

  it("persists a non-overlapping rotation within the manager region scope", async () => {
    const rotations = new FakeRotations([northRotation]);
    const saved = await new OnCallRotationService(rotations).save({ actor: manager, rotation: {
      region: "North", startsAt: new Date("2026-08-08T00:00:00.000Z"), endsAt: new Date("2026-08-15T00:00:00.000Z"),
      primary: { email: "next@example.test", displayName: "Next engineer" },
    } });
    expect(saved).toMatchObject({ id: 2, region: "North" });
    expect(rotations.items).toHaveLength(2);
  });
});
