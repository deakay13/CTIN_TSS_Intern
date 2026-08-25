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

  it("uses three separate steps before submitting", () => {
    expect(component).toContain('label: "Ánh xạ cột"');
    expect(component).toContain('label: "Kiểm tra dữ liệu"');
    expect(component).toContain('label: "Xác nhận import"');
    expect(component).toContain("Ánh xạ tất cả cột cần import");
    expect(component).toContain("Trường nhận dữ liệu trong hệ thống");
    expect(component).toContain("Cột nguồn trong Excel");
    expect(component).toContain("mappingTargetInput");
    expect(component).toContain("Kiểm tra dữ liệu hệ thống đã nhận");
    expect(component).toContain("Chọn tất cả hợp lệ");
    expect(component).toContain("Cảnh báo liên kết");
    expect(component).toContain("Không có dòng hợp lệ");
    expect(component).toContain("Đã có chính sách");
    expect(component).toContain("Đã có cảnh báo");
    expect(component).toContain('currentStep === 3');
    expect(component).toContain("Bắt đầu import");
    expect(component).toContain("selectedRowNumbers");
    expect(component).toContain("selectedWarningKeys");
  });

  it("keeps the two workflows independent", () => {
    expect(component).toContain("Import chính sách SLA và liên kết dự án");
    expect(component).toContain("Import chính sách cảnh báo SLA");
  });

  it("covers desktop, tablet, mobile, focus, and reduced motion", () => {
    expect(stylesheet).toContain("grid-template-columns: minmax(220px, 1fr) minmax(260px, 1fr)");
    expect(stylesheet).toContain("grid-template-columns: repeat(3");
    expect(stylesheet).toContain("@media (max-width: 1024px)");
    expect(stylesheet).toContain("@media (max-width: 768px)");
    expect(stylesheet).toContain(":focus-visible");
    expect(stylesheet).toContain("@media (prefers-reduced-motion: reduce)");
    expect(stylesheet).toContain("min-height: 44px");
  });
});
