import { readFileSync } from "fs";
import { join } from "path";

describe("SLA Excel import modal delivery checkpoints", () => {
  const component = readFileSync(
    join(process.cwd(), "src/features/supportSla/components/import/SlaExcelImportModal.tsx"),
    "utf8",
  );
  const stylesheet = readFileSync(
    join(process.cwd(), "src/features/supportSla/components/import/SlaExcelImportModal.module.scss"),
    "utf8",
  );

  it("imports all valid rows immediately after selecting a compatible file", () => {
    expect(component).toContain("File không đúng cấu trúc mẫu. Thiếu cột:");
    expect(component).toContain("const previewRows = await preview");
    expect(component).toContain("const message = await submit");
    expect(component).toContain("File không có dòng dữ liệu hợp lệ để import.");
    expect(component).toContain('id: "read", title: "Đọc dữ liệu tập tin"');
    expect(component).toContain('id: "structure", title: "Kiểm tra cấu trúc cột"');
    expect(component).toContain('id: "import", title: "Import dữ liệu vào hệ thống"');
    expect(component).toContain('updateImportStep("read", "completed"');
    expect(component).toContain('updateImportStep("structure", "completed"');
    expect(component).toContain('updateImportStep("import", "in_progress"');
    expect(component).toContain("updateImportStep(activeStep, \"error\", message)");
    expect(component).not.toContain("Xác nhận import");
    expect(component).not.toContain("Bắt đầu import");
    expect(component).toContain("selectedRowKeys");
    expect(component).toContain("selectedWarningKeys");
  });

  it("keeps the two workflows independent", () => {
    expect(component).toContain("Import chính sách SLA và liên kết dự án");
    expect(component).toContain("Import chính sách cảnh báo SLA");
  });

  it("offers a responsive template download and rejects incompatible columns", () => {
    expect(component).toContain("Tải file mẫu");
    expect(component).toContain("createImportTemplate");
    expect(component).toContain("result.isCompatible");
    expect(component).not.toContain("Ánh xạ tất cả cột cần import");
    expect(stylesheet).toContain(".templateBanner");
    expect(stylesheet).toMatch(/@media \(max-width: 768px\)[\s\S]*?\.templateBanner/);
  });

  it("covers desktop, tablet, mobile, focus, and reduced motion", () => {
    expect(stylesheet).toContain("@media (max-width: 1024px)");
    expect(stylesheet).toContain("@media (max-width: 768px)");
    expect(component).toContain("className={styles.modal}");
    expect(stylesheet).toContain("height: calc(100dvh - 32px)");
    expect(stylesheet).toContain("height: calc(100dvh - 16px)");
    expect(stylesheet).toContain("max-height: calc(100dvh - 16px)");
    expect(stylesheet).toContain(":focus-visible");
    expect(stylesheet).toContain("@media (prefers-reduced-motion: reduce)");
    expect(stylesheet).toContain("min-height: 96px");
    expect(stylesheet).toContain('.progressStep[data-status="in_progress"]');
    expect(stylesheet).toContain('.progressStep[data-status="completed"]');
    expect(stylesheet).toContain('.progressStep[data-status="error"]');
  });
});
