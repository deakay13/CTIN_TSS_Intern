import {
  createFrmTestRuntime,
  type IFrmTestActor,
} from "../fakes/frmTestBuilders";

const manager: IFrmTestActor = {
  isActive: true,
  roles: ["OperationsManager"],
};

describe("FieldDefinitionService", () => {
  it("keeps field configuration ordered and unique within a version", async () => {
    const { fieldService } = createFrmTestRuntime(manager);
    const saved = await fieldService.saveFields("CLOSE-DEFAULT", 2, [
      {
        fieldCode: "Second",
        label: "Second",
        type: "SingleLine",
        required: false,
        displayOrder: 2,
      },
      {
        fieldCode: "First",
        label: "First",
        type: "SingleLine",
        required: true,
        displayOrder: 1,
      },
    ]);

    expect(saved.map((item) => item.fieldCode)).toEqual(["First", "Second"]);
  });

  it("keeps Published template field definitions immutable", async () => {
    const { fieldService } = createFrmTestRuntime(manager);

    await expect(fieldService.saveFields("RESOLVE-DEFAULT", 1, []))
      .rejects.toThrow("Bản nháp");
  });
});
