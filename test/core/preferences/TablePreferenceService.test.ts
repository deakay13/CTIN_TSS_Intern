import {
  buildTablePreferenceKey,
  createDefaultTablePreferenceSettings,
  normalizeHiddenColumnIds,
  normalizeColumnOrder,
  normalizeUserEmail,
  parseTablePreferenceSettings,
} from "../../../src/core/preferences/TablePreferenceService";
import TablePreferenceService from "../../../src/core/preferences/TablePreferenceService";

const DEFAULT_COLUMNS = ["updatedAt", "projectCode", "projectName", "actions"];

describe("TablePreferenceService helpers", () => {
  it("normalizes email and builds a cross-site preference key", () => {
    expect(normalizeUserEmail("  User.Name@CTIN.VN ")).toBe("user.name@ctin.vn");
    expect(buildTablePreferenceKey(" User.Name@CTIN.VN ", "TSS.PROJECT-LIST")).toBe(
      "user.name@ctin.vn|tss.project-list",
    );
  });

  it("keeps a valid saved order and appends newly introduced columns", () => {
    expect(
      normalizeColumnOrder(
        ["projectName", "updatedAt"],
        DEFAULT_COLUMNS,
      ),
    ).toEqual(["projectName", "updatedAt", "projectCode", "actions"]);
  });

  it("removes unknown and duplicate column ids", () => {
    expect(
      normalizeColumnOrder(
        ["projectName", "removedColumn", "projectName", "actions"],
        DEFAULT_COLUMNS,
      ),
    ).toEqual(["projectName", "actions", "updatedAt", "projectCode"]);
  });

  it("keeps at least one column visible", () => {
    expect(normalizeHiddenColumnIds(DEFAULT_COLUMNS, DEFAULT_COLUMNS)).toEqual([
      "projectCode",
      "projectName",
      "actions",
    ]);
  });

  it("falls back to defaults when JSON is invalid", () => {
    expect(parseTablePreferenceSettings("{invalid", DEFAULT_COLUMNS)).toEqual(
      createDefaultTablePreferenceSettings(DEFAULT_COLUMNS),
    );
  });

  it("sanitizes all extensible settings against known columns", () => {
    const settings = parseTablePreferenceSettings(
      JSON.stringify({
        columnOrder: ["actions", "projectName"],
        hiddenColumnIds: ["projectCode", "unknown"],
        columnWidths: { projectName: 320, unknown: 999, actions: -10 },
        pinnedColumns: {
          left: ["updatedAt", "unknown"],
          right: ["actions", "actions"],
        },
      }),
      DEFAULT_COLUMNS,
    );

    expect(settings).toEqual({
      columnOrder: ["actions", "projectName", "updatedAt", "projectCode"],
      hiddenColumnIds: ["projectCode"],
      columnWidths: { projectName: 320 },
      pinnedColumns: { left: ["updatedAt"], right: ["actions"] },
    });
  });

  it("loads and merges persisted settings through the repository", async () => {
    const repository = {
      getByKey: jest.fn().mockResolvedValue({
        id: 12,
        preferenceKey: "user@ctin.vn|tss.project-list",
        userEmail: "user@ctin.vn",
        screenKey: "tss.project-list",
        settingsJson: JSON.stringify({ columnOrder: ["projectName"] }),
        schemaVersion: 1,
      }),
    };
    const service = new TablePreferenceService(repository as never);

    const result = await service.load(
      " User@CTIN.VN ",
      "tss.project-list",
      DEFAULT_COLUMNS,
    );

    expect(repository.getByKey).toHaveBeenCalledWith(
      "user@ctin.vn|tss.project-list",
      undefined,
    );
    expect(result.settings.columnOrder).toEqual([
      "projectName",
      "updatedAt",
      "projectCode",
      "actions",
    ]);
  });

  it("saves a normalized record without using Title", async () => {
    const repository = {
      upsert: jest.fn().mockImplementation(async (record) => ({ ...record, id: 15 })),
    };
    const service = new TablePreferenceService(repository as never);
    const settings = createDefaultTablePreferenceSettings(DEFAULT_COLUMNS);

    await service.save(
      undefined,
      " User@CTIN.VN ",
      "TSS.PROJECT-LIST",
      settings,
    );

    expect(repository.upsert).toHaveBeenCalledWith({
      id: undefined,
      preferenceKey: "user@ctin.vn|tss.project-list",
      userEmail: "user@ctin.vn",
      screenKey: "tss.project-list",
      settingsJson: JSON.stringify(settings),
      schemaVersion: 1,
    });
    expect(repository.upsert.mock.calls[0][0]).not.toHaveProperty("title");
  });
});
