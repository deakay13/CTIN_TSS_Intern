import * as React from "react";
import { act, create } from "react-test-renderer";

import { SupportImportPage, type IImportConfirmationResult, type IImportReconciliation, type IImportPreview, type IImportSchema } from "@features/supportImport";

const schema: IImportSchema = {
  entityType: "SupportProject",
  columns: [{ sourceColumn: "Code", targetField: "code", required: true }],
  businessKeyFields: ["code"],
  foreignReferences: [],
};
const preview: IImportPreview = {
  batchId: "batch-visible",
  entityType: "SupportProject",
  totalRecordCount: 2,
  validRecordCount: 2,
  invalidRecordCount: 0,
  validations: [],
};
const confirmation: IImportConfirmationResult = {
  batch: { id: "batch-visible", entityType: "SupportProject", sourceName: "projects.json", createdAt: new Date(), status: "Confirmed", records: [], validations: [] },
  persistedRecordCount: 2,
  rejectedRecordCount: 0,
};
const reconciliation: IImportReconciliation = {
  batchId: "batch-visible",
  expectedRecordCount: 2,
  persistedRecordCount: 2,
  rejectedRecordCount: 0,
  outstandingBusinessKeys: [],
  isReconciled: true,
};

describe("SupportImportPage", () => {
  it("stages, confirms and renders reconciliation through the injected datasource", async () => {
    const renderer = create(React.createElement(SupportImportPage, {
      schemas: [schema],
      sources: [{ sourceName: "projects.json", columns: ["Code"], rows: [["HTKT-001"], ["HTKT-002"]] }],
      dataSource: { stage: async () => preview, confirm: async () => confirmation, reconcile: async () => reconciliation },
    }));

    await act(async () => {
      renderer.root.findByProps({ "aria-label": "Xem trước dữ liệu nhập" }).props.onClick();
      await Promise.resolve();
    });
    expect(renderer.root.findByProps({ "data-preview": "batch-visible" }).findByType("p").children).toEqual(expect.arrayContaining(["2", " hợp lệ · "]));

    await act(async () => {
      renderer.root.findByProps({ "aria-label": "Xác nhận nhập" }).props.onClick();
      await Promise.resolve();
    });
    expect(renderer.root.findByProps({ "data-reconciliation": "batch-visible" }).findByType("strong").children).toContain("Đối soát khớp");
  });
});
