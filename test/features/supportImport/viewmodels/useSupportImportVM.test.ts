import * as React from "react";
import { act, create } from "react-test-renderer";

import {
  useSupportImportVM,
  type ISupportImportDataSource,
  type IImportConfirmationResult,
  type IImportPreview,
  type IImportSchema,
  type ITabularImportSource,
} from "@features/supportImport";

const schema: IImportSchema = {
  entityType: "SupportProject",
  columns: [{ sourceColumn: "Code", targetField: "code", required: true }],
  businessKeyFields: ["code"],
  foreignReferences: [],
};
const source: ITabularImportSource = { sourceName: "projects.json", columns: ["Code"], rows: [["HTKT-001"]] };
const preview: IImportPreview = {
  batchId: "batch-1",
  entityType: "SupportProject",
  totalRecordCount: 1,
  validRecordCount: 1,
  invalidRecordCount: 0,
  validations: [],
};

const dataSource: ISupportImportDataSource = {
  stage: async () => preview,
  confirm: async () => ({ batch: { id: "batch-1", entityType: "SupportProject", sourceName: "projects.json", createdAt: new Date(), status: "Confirmed", records: [], validations: [] } as IImportConfirmationResult["batch"], persistedRecordCount: 1, rejectedRecordCount: 0 }),
  reconcile: async () => ({ batchId: "batch-1", expectedRecordCount: 1, persistedRecordCount: 1, rejectedRecordCount: 0, outstandingBusinessKeys: [] as readonly string[], isReconciled: true }),
};

const ImportProbe: React.FC = () => {
  const vm = useSupportImportVM({ dataSource });
  React.useEffect(() => { void vm.stage(source, schema); }, []);
  return React.createElement("span", undefined, vm.preview?.batchId || "empty");
};

describe("useSupportImportVM", () => {
  it("stages a source through the datasource and exposes its validation preview", async () => {
    const renderer = create(React.createElement(ImportProbe));

    await act(async () => { await Promise.resolve(); });

    expect(renderer.toJSON()).toEqual({ type: "span", props: {}, children: ["batch-1"] });
  });
});
