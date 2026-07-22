import MockSupportImportDataSource from "@features/supportMock/MockSupportImportDataSource";
import type { IImportSchema, ITabularImportSource } from "@features/supportImport";

const schema: IImportSchema = {
  entityType: "SupportProject",
  columns: [{ sourceColumn: "Code", targetField: "code", required: true }],
  businessKeyFields: ["code"],
  foreignReferences: [],
};
const source: ITabularImportSource = {
  sourceName: "projects.json",
  columns: ["Code"],
  rows: [["HTKT-001"]],
};

describe("MockSupportImportDataSource", () => {
  it("keeps staged batches and their reconciliation in its mock storage", async () => {
    const storage = new Map<string, string>();
    const dataSource = new MockSupportImportDataSource(storage, () => new Date("2026-07-22T08:00:00.000Z"));

    const preview = await dataSource.stage(source, schema);
    const result = await dataSource.confirm(preview.batchId);
    const reconciliation = await dataSource.reconcile(preview.batchId);

    expect(result.persistedRecordCount).toBe(1);
    expect(reconciliation).toMatchObject({ expectedRecordCount: 1, persistedRecordCount: 1, isReconciled: true });
  });
});
