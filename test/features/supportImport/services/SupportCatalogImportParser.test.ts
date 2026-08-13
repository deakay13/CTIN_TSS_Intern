import SupportCatalogImportParser from "../../../../src/features/supportImport/services/SupportCatalogImportParser";
import type { IImportSchema, ITabularImportSource } from "../../../../src/features/supportImport/models/IImportSchema";

describe("SupportCatalogImportParser - Unit Tests", () => {
  const parser = new SupportCatalogImportParser();

  const mockSchema: IImportSchema = {
    entityType: "Asset",
    businessKeyFields: ["assetCode"],
    columns: [
      { sourceColumn: "Mã Tài Sản", targetField: "assetCode", required: true },
      { sourceColumn: "Tên Thiết Bị", targetField: "assetName", required: true },
      { sourceColumn: "Số Serial", targetField: "serialNumber", required: false },
    ],
    foreignReferences: [],
  };

  it("parses tabular import source correctly matching schema columns", () => {
    const source: ITabularImportSource = {
      sourceName: "ImportAssets_2026.xlsx",
      columns: ["Mã Tài Sản", "Tên Thiết Bị", "Số Serial"],
      rows: [
        ["AST-001", "Cisco Catalyst 9300", "SN-9300-01"],
        ["AST-002", "Juniper EX4300", "SN-4300-02"],
      ],
    };

    const result = parser.parse(source, mockSchema);

    expect(result.sourceName).toBe("ImportAssets_2026.xlsx");
    expect(result.entityType).toBe("Asset");
    expect(result.missingSourceColumns).toHaveLength(0);
    expect(result.records).toHaveLength(2);

    expect(result.records[0].sourceRow).toBe(2); // row 1 header + row 1 index 0 => row 2
    expect(result.records[0].values.assetCode).toBe("AST-001");
    expect(result.records[0].values.assetName).toBe("Cisco Catalyst 9300");
    expect(result.records[0].businessKey).toBe("AST-001");
  });

  it("identifies missing source columns when headers do not match schema", () => {
    const source: ITabularImportSource = {
      sourceName: "BadHeader.xlsx",
      columns: ["Mã Tài Sản", "Cột Lạ"],
      rows: [["AST-001", "Gió"]],
    };

    const result = parser.parse(source, mockSchema);

    expect(result.missingSourceColumns).toContain("Tên Thiết Bị");
    expect(result.missingSourceColumns).toContain("Số Serial");
  });
});
