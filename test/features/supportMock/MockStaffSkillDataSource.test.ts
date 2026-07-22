import type { IStaffSkill } from "@features/staffSkills";
import MockStaffSkillDataSource from "@features/supportMock/MockStaffSkillDataSource";

const record: IStaffSkill = {
  id: 1,
  email: "engineer@ctin.vn",
  displayName: "Kỹ sư HTKT",
  skillName: "Network Operations",
  level: "Advanced",
  regions: ["North"],
  isActive: true,
};

describe("MockStaffSkillDataSource", () => {
  it("persists a normalized staff skill and prevents duplicate employee-skill pairs", async () => {
    const source = new MockStaffSkillDataSource(new Map<string, string>(), [record]);

    await expect(source.save({
      ...record,
      email: "NEW.ENGINEER@CTIN.VN ",
      displayName: " Kỹ sư mới ",
      skillName: "Server Operations",
      regions: ["Central"],
    })).resolves.toMatchObject({ id: 2, email: "new.engineer@ctin.vn", displayName: "Kỹ sư mới" });
    await expect(source.save({ ...record, email: " ENGINEER@CTIN.VN " })).rejects.toThrow("đã có kỹ năng");
  });
});
