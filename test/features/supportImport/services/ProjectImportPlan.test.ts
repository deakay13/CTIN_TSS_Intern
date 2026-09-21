import type { IParsedProjectRecord } from "../../../../src/features/supportImport/services/ProjectDataParser";
import { buildProjectImportPreview } from "../../../../src/features/supportImport/services/ProjectImportComparison";
import { createProjectImportPlan } from "../../../../src/features/supportImport/services/ProjectImportPlan";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const rec = (changes: Partial<IParsedProjectRecord> = {}): IParsedProjectRecord => ({
  sourceRow: 2,
  projectCode: "PROJ-A",
  projectName: "Dự án A",
  po: "PO-1",
  deviceName: "Router",
  partNumber: "PN-1",
  serialNumber: "SN-1",
  customer: "KH-1",
  startDate: "2026-01-01",
  endDate: "2026-12-31",
  supplier: "V-1",
  startDateSup: "2026-01-01",
  endDateSup: "2026-12-31",
  customerWarning: "30",
  vendorWarning: "15",
  snWarranty: "36",
  updatedDate: "2026-09-05",
  ...changes,
});

const dev = (changes: Record<string, unknown> = {}) => ({
  id: 10,
  deviceCode: "SN-1",
  serialNumber: "SN-1",
  deviceName: "Router",
  partNumber: "PN-1",
  vendorCode: "V-1",
  supportStartAt: "2026-01-01T00:00:00Z",
  supportEndAt: "2026-12-31T00:00:00Z",
  ...changes,
});

const proj = (changes: Record<string, unknown> = {}) => ({
  projectCode: "PROJ-A",
  projectName: "Dự án A",
  customer: "KH-1",
  po: "PO-1",
  startDate: "2026-01-01T00:00:00Z",
  endDate: "2026-12-31T00:00:00Z",
  customerWarning: "30",
  deviceIds: [10],
  ...changes,
});

/** Build preview + plan from synthetic records + SharePoint stubs. */
function plan(
  records: IParsedProjectRecord[],
  devices: ReturnType<typeof dev>[] = [],
  projects: ReturnType<typeof proj>[] = [],
) {
  const comparisonRows = buildProjectImportPreview(records, devices as any, projects as any);
  return createProjectImportPlan(records, comparisonRows, []);
}

/** Return message for the given sourceRow from heldRows; throws if not held. */
function heldMsg(p: ReturnType<typeof plan>, sourceRow: number): string {
  const entry = p.heldRows.find(r => r.sourceRow === sourceRow);
  if (!entry) throw new Error(`Row ${sourceRow} is not in heldRows`);
  return entry.message;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("createProjectImportPlan – sibling held-row messages", () => {
  // -------------------------------------------------------------------------
  // 1. Same-project serial conflict: the sibling (row without own error)
  //    must explain WHY — with actual field label, values, and row numbers.
  //
  // Scenario mirrors the production case TAVNCBB22260:
  //   serial NNTMRT1J318V has conflicting partNumber across two rows (44658 & 44945).
  //   serial NNTMRT1HXN3X appears in the same project as a valid "new" row (44961)
  //   but is held as a sibling. Its message must include the field/value detail.
  // -------------------------------------------------------------------------
  it("sibling receives cause detail including field label, values, and row numbers", () => {
    // Two records for the SAME serial with differing partNumber → conflict message
    const conflicting1 = rec({
      sourceRow: 44658,
      serialNumber: "NNTMRT1J318V",
      partNumber: "NTZ707QC",
      projectCode: "TAVNCBB22260",
      projectName: "Dự án TAV",
    });
    const conflicting2 = rec({
      sourceRow: 44945,
      serialNumber: "NNTMRT1J318V",
      partNumber: "NTZ707QC / NTK555JA",
      projectCode: "TAVNCBB22260",
      projectName: "Dự án TAV",
    });
    // Valid sibling: different serial, same project, no own error
    const sibling = rec({
      sourceRow: 44961,
      serialNumber: "NNTMRT1HXN3X",
      partNumber: "NTZ707QC",
      projectCode: "TAVNCBB22260",
      projectName: "Dự án TAV",
    });

    const p = plan([conflicting1, conflicting2, sibling], [], []);

    // All three rows are held (project has error)
    expect(p.heldRows.length).toBe(3);
    // No row is eligible
    expect(p.eligibleRecords.length).toBe(0);

    const sibMsg = heldMsg(p, 44961);

    // Preamble: says no individual blocking error detected
    expect(sibMsg).toContain("chưa phát hiện lỗi chặn nhập");
    // Context: identifies the project by code
    expect(sibMsg).toContain("TAVNCBB22260");
    // Cause example must mention: the field label
    expect(sibMsg).toContain("Mã linh kiện");
    // The serial for which the conflict was detected
    expect(sibMsg).toContain("NNTMRT1J318V");
    // Both conflicting values
    expect(sibMsg).toContain("NTZ707QC");
    expect(sibMsg).toContain("NTK555JA");
    // Original Excel row numbers
    expect(sibMsg).toContain("44658");
    expect(sibMsg).toContain("44945");
    // Should NOT claim the row fully correct
    expect(sibMsg).not.toContain("chưa có lỗi");
  });

  // -------------------------------------------------------------------------
  // 2. Missing serial is skipped by the import service and does not hold a project.
  // -------------------------------------------------------------------------
  it("does not hold a project because one row has no serial", () => {
    const missingSerial = rec({ sourceRow: 5, serialNumber: "", projectCode: "PROJ-B", projectName: "Dự án B" });
    const validSibling = rec({ sourceRow: 6, serialNumber: "SN-GOOD", projectCode: "PROJ-B", projectName: "Dự án B" });

    const p = plan([missingSerial, validSibling], [], []);

    expect(p.eligibleRecords).toHaveLength(2);
    expect(p.heldRows).toEqual([]);
  });

  it("does not include internal-whitespace serials in the preview, held rows, or import plan", () => {
    const ignored = rec({ sourceRow: 7, serialNumber: "20 module", projectCode: "PROJ-B", projectName: "" });
    const valid = rec({ sourceRow: 8, serialNumber: "SN-GOOD", projectCode: "PROJ-B", projectName: "Dự án B" });

    const p = plan([ignored, valid], [], []);

    expect(p.comparisonRows.map(row => row.sourceRow)).toEqual([8]);
    expect(p.heldRows).toEqual([]);
    expect(p.eligibleRecords).toEqual([expect.objectContaining({ sourceRow: 8 })]);
  });

  // -------------------------------------------------------------------------
  // 3. Invalid updatedDate error: sibling must reference the actual cause.
  // -------------------------------------------------------------------------
  it("sibling message references invalid updatedDate cause", () => {
    const badDate = rec({ sourceRow: 10, updatedDate: "31/02/2026", projectCode: "PROJ-C", projectName: "Dự án C" });
    const sibling = rec({ sourceRow: 11, serialNumber: "SN-X", projectCode: "PROJ-C", projectName: "Dự án C" });

    const p = plan([badDate, sibling], [], []);

    expect(p.eligibleRecords.length).toBe(0);
    const sibMsg = heldMsg(p, 11);
    expect(sibMsg).toContain("chưa phát hiện lỗi chặn nhập");
    // Must mention the date issue
    expect(sibMsg.toLowerCase()).toContain("ngày cập nhật");
  });

  // -------------------------------------------------------------------------
  // 4. Duplicate cause messages appear only once (Set deduplication).
  //    Two rows that produce the SAME error text should show it only once
  //    in the sibling's cause summary.
  // -------------------------------------------------------------------------
  it("duplicate cause messages are deduplicated in the sibling summary", () => {
    // Device conflicts affect the shared serial; a different serial remains a sibling.
    const r1 = rec({ sourceRow: 20, projectName: "Name A", serialNumber: "SN-1", partNumber: "PN-A", projectCode: "PROJ-D" });
    const r2 = rec({ sourceRow: 21, projectName: "Name A", serialNumber: "SN-1", partNumber: "PN-B", projectCode: "PROJ-D" });
    const sibling = rec({ sourceRow: 22, projectName: "Name A", serialNumber: "SN-3", projectCode: "PROJ-D" });

    const p = plan([r1, r2, sibling], [], []);
    const sibMsg = heldMsg(p, 22);

    // Count how many times "Một số lỗi cần xử lý" header appears — should be once
    const causeHeaderCount = (sibMsg.match(/Một số lỗi cần xử lý/g) || []).length;
    expect(causeHeaderCount).toBe(1);

    const occurrences = (sibMsg.match(/cột "Part Number" \(Mã linh kiện\)/g) || []).length;
    expect(occurrences).toBe(1);
  });

  // -------------------------------------------------------------------------
  // 5. More than 2 distinct causes → bounded to 2 examples + remainder count.
  // -------------------------------------------------------------------------
  it("shows at most 2 examples and a remainder count when there are >2 causes", () => {
    // Produce 3 distinct error types on the same project:
    //   causes 1 and 2: conflicting part number and support start date
    //   cause 3: invalid updatedDate
    const r1 = rec({ sourceRow: 30, projectName: "Name A", serialNumber: "SN-X1", partNumber: "PN-A", startDateSup: "2024-01-01", projectCode: "PROJ-E" });
    const r2 = rec({ sourceRow: 31, projectName: "Name A", serialNumber: "SN-X1", partNumber: "PN-B", startDateSup: "2024-02-01", projectCode: "PROJ-E" });
    const r3 = rec({ sourceRow: 32, updatedDate: "31/02/2026", serialNumber: "SN-X3", projectCode: "PROJ-E", projectName: "Name A" });
    const sibling = rec({ sourceRow: 34, serialNumber: "SN-CLEAN", projectCode: "PROJ-E", projectName: "Name A" });

    const p = plan([r1, r2, r3, sibling], [], []);
    const sibMsg = heldMsg(p, 34);

    // Must have "Một số lỗi cần xử lý" section
    expect(sibMsg).toContain("Một số lỗi cần xử lý");
    // Must have "1." and "2." entries
    expect(sibMsg).toContain("1.");
    expect(sibMsg).toContain("2.");
    // Must mention remainder
    expect(sibMsg).toMatch(/Còn \d+ thông báo lỗi khác/);
    // Four distinct messages: the duplicate project+serial pair, part number conflict,
    // support-date conflict, and invalid updated date.
    const match = /Còn (\d+) thông báo lỗi khác/.exec(sibMsg);
    expect(Number(match?.[1])).toBe(1);
  });

  // -------------------------------------------------------------------------
  // 6. Many siblings share the SAME bounded text and selection is unchanged.
  //    eligibleRecords / heldRows counts must be stable regardless of siblings.
  // -------------------------------------------------------------------------
  it("all siblings receive identical bounded cause text, selection counts unchanged", () => {
    const error = rec({ sourceRow: 40, serialNumber: "SN-ERR", partNumber: "PN-A", projectCode: "PROJ-F", projectName: "Dự án F" });
    const errorDuplicate = rec({ sourceRow: 46, serialNumber: "SN-ERR", partNumber: "PN-B", projectCode: "PROJ-F", projectName: "Dự án F" });
    const sibs = [41, 42, 43, 44, 45].map(row =>
      rec({ sourceRow: row, serialNumber: `SN-OK-${row}`, projectCode: "PROJ-F", projectName: "Dự án F" })
    );

    const p = plan([error, errorDuplicate, ...sibs], [], []);

    // All 7 rows held, 0 eligible
    expect(p.eligibleRecords.length).toBe(0);
    expect(p.heldRows.length).toBe(7);

    // All sibling messages must be identical (computed once, reused)
    const sibMessages = sibs.map(s => heldMsg(p, s.sourceRow!));
    expect(new Set(sibMessages).size).toBe(1);

    // The cause text must contain the conflicting Part Number field.
    expect(sibMessages[0]).toContain("Mã linh kiện");
  });

  // -------------------------------------------------------------------------
  // 7. Rows WITH their own errors retain their own detailed message (not replaced
  //    with sibling summary).
  // -------------------------------------------------------------------------
  it("own-error rows retain their own detailed message", () => {
    const errorRow = rec({ sourceRow: 50, serialNumber: "SN-CONFLICT", partNumber: "PN-A", projectCode: "PROJ-G", projectName: "Dự án G" });
    const errorRow2 = rec({ sourceRow: 51, serialNumber: "SN-CONFLICT", partNumber: "PN-B", projectCode: "PROJ-G", projectName: "Dự án G" });

    const p = plan([errorRow, errorRow2], [], []);

    const msg50 = heldMsg(p, 50);
    const msg51 = heldMsg(p, 51);

    // Both rows are error rows (they have the conflict), so they should each
    // have their OWN error detail, NOT the sibling "chưa phát hiện lỗi chặn nhập" preamble.
    expect(msg50).not.toContain("chưa phát hiện lỗi chặn nhập");
    expect(msg51).not.toContain("chưa phát hiện lỗi chặn nhập");
    // Both contain the actual cause
    expect(msg50 + msg51).toContain("Mã linh kiện");
  });

  // -------------------------------------------------------------------------
  // 8. All-eligible project: no rows held, no changes to selection.
  // -------------------------------------------------------------------------
  it("all-eligible project produces zero held rows", () => {
    const records = [
      rec({ sourceRow: 60, serialNumber: "SN-A" }),
      rec({ sourceRow: 61, serialNumber: "SN-B" }),
    ];
    const devices = [
      dev({ id: 10, serialNumber: "SN-A", deviceCode: "SN-A" }),
      dev({ id: 11, serialNumber: "SN-B", deviceCode: "SN-B" }),
    ];
    const projects = [proj({ deviceIds: [10, 11] })];

    const p = plan(records, devices, projects);

    expect(p.heldRows.length).toBe(0);
    expect(p.eligibleRecords.length).toBe(2);
    expect(p.heldProjectCount).toBe(0);
    expect(p.eligibleProjectCount).toBe(1);
  });

  // -------------------------------------------------------------------------
  // 9. Missing-message fallback: when group.errorMessages is empty (e.g., the
  //    invalid preview rows have no messages), sibling gets a meaningful fallback
  //    and held reason is never empty.
  // -------------------------------------------------------------------------
  it("provides a fallback held reason when group has no error messages", () => {
    // Manufacture a scenario where preview status is "invalid" but messages=[]
    // by injecting directly without going through buildProjectImportPreview.
    const records = [
      rec({ sourceRow: 70, serialNumber: "SN-ERR2", projectCode: "PROJ-H", projectName: "Dự án H" }),
      rec({ sourceRow: 71, serialNumber: "SN-SIBLING", projectCode: "PROJ-H", projectName: "Dự án H" }),
    ];
    // Build preview normally first, then patch messages to [] for the error row
    const preview = buildProjectImportPreview(records, [], []);
    // Patch: make sourceRow 70 have status=invalid but empty messages (simulating missing-detail preview)
    const patched = preview.map(row =>
      row.sourceRow === 70 ? { ...row, status: "invalid" as const, messages: [] } : row
    );

    const p = createProjectImportPlan(records, patched, []);

    // The sibling (row 71) must have a non-empty held reason
    const sibMsg = heldMsg(p, 71);
    expect(sibMsg.trim().length).toBeGreaterThan(0);
    // And the fallback text appears when there are no errorMessages
    expect(sibMsg).toContain("chưa được ghi nhận chi tiết");
  });

  // -------------------------------------------------------------------------
  // 10. Cause examples are capped at 600 characters each with ellipsis.
  // -------------------------------------------------------------------------
  it("caps each cause example at 600 characters with an ellipsis", () => {
    // Inject a very long message directly via auditIssues
    const longMessage = "X".repeat(700);
    const records = [
      rec({ sourceRow: 80, serialNumber: "SN-LONG", projectCode: "PROJ-I", projectName: "Dự án I" }),
      rec({ sourceRow: 81, serialNumber: "SN-SIBLING2", projectCode: "PROJ-I", projectName: "Dự án I" }),
    ];
    const preview = buildProjectImportPreview(records, [], []);
    const p = createProjectImportPlan(records, preview, [
      { code: "EXCEL_CONFLICT", message: longMessage, sourceRows: [80] },
    ]);

    const sibMsg = heldMsg(p, 81);
    // The long message should be truncated with ellipsis (…)
    expect(sibMsg).toContain("…");
    // Total message length should be bounded (rough guard: < 2000)
    expect(sibMsg.length).toBeLessThan(2000);
  });
});
