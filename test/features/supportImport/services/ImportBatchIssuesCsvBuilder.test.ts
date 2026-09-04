import { buildImportBatchIssuesCsv } from "@features/supportImport/services/ImportBatchIssuesCsvBuilder";

const BOM = String.fromCharCode(0xfeff);

describe("buildImportBatchIssuesCsv", () => {
  it("builds a BOM-prefixed CSV with a header row when there are no issues", () => {
    const csv = buildImportBatchIssuesCsv([], []);

    expect(csv).toBe(`${BOM}Loại,Dòng Excel,Chi tiết`);
  });

  it("lists failed rows before conflicts, each with its source row and message", () => {
    const csv = buildImportBatchIssuesCsv(
      [{ sourceRow: 5, message: "Thiếu Tên dự án." }],
      [{ sourceRow: 8, entity: "Dự án", field: "Tên dự án", existingValue: "Cũ", importValue: "Mới" }],
    );
    const lines = csv.replace(BOM, "").split("\r\n");

    expect(lines[1]).toBe("Lỗi,5,Thiếu Tên dự án.");
    expect(lines[2]).toBe('Xung đột,8,"Dự án · Tên dự án đang là ""Cũ"", file là ""Mới""."');
  });

  it("escapes a leading formula character to prevent CSV injection when opened in a spreadsheet", () => {
    const csv = buildImportBatchIssuesCsv([{ sourceRow: 2, message: "=CMD|'/C calc'!A0" }], []);

    expect(csv).toContain("'=CMD");
  });
});
