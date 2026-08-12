import SupportCatalogImportValidator from "../../../../src/features/supportImport/services/SupportCatalogImportValidator";
import type { IImportSchema, IParsedImport } from "../../../../src/features/supportImport/models/IImportSchema";

describe("SupportCatalogImportValidator - Unit Tests", () => {
  let mockResolver: any;
  let validator: SupportCatalogImportValidator;

  const mockSchema: IImportSchema = {
    entityType: "Asset",
    businessKeyFields: ["assetCode"],
    columns: [
      { sourceColumn: "Mã Tài Sản", targetField: "assetCode", required: true },
      { sourceColumn: "Tên Thiết Bị", targetField: "assetName", required: true },
      { sourceColumn: "Mã Dự Án", targetField: "projectCode", required: false },
    ],
    foreignReferences: [
      { field: "projectCode", referenceType: "SupportProject" },
    ],
  };

  beforeEach(() => {
    mockResolver = {
      exists: jest.fn(),
    };
    validator = new SupportCatalogImportValidator(mockResolver);
  });

  it("validates required fields, missing business key, and duplicate keys", async () => {
    const parsedImport: IParsedImport = {
      sourceName: "TestImport.xlsx",
      entityType: "Asset",
      missingSourceColumns: [],
      records: [
        { sourceRow: 2, values: { assetCode: "AST-100", assetName: "" }, businessKey: "AST-100" }, // Missing assetName
        { sourceRow: 3, values: { assetCode: "AST-100", assetName: "Switch 2" }, businessKey: "AST-100" }, // Duplicate AST-100
        { sourceRow: 4, values: { assetCode: "", assetName: "Switch 3" }, businessKey: "" }, // Missing key
      ],
    };

    const validations = await validator.validate(parsedImport, mockSchema);

    expect(validations.some(v => v.code === "MissingRequiredValue" && v.field === "assetName")).toBe(true);
    expect(validations.some(v => v.code === "DuplicateBusinessKey" && v.value === "AST-100")).toBe(true);
    expect(validations.some(v => v.code === "MissingBusinessKey" && v.sourceRow === 4)).toBe(true);
  });

  it("validates foreign references using resolver", async () => {
    mockResolver.exists.mockImplementation(async (refType: string, val: string) => {
      return val === "PRJ-VALID";
    });

    const parsedImport: IParsedImport = {
      sourceName: "RefImport.xlsx",
      entityType: "Asset",
      missingSourceColumns: [],
      records: [
        { sourceRow: 2, values: { assetCode: "AST-1", assetName: "Device 1", projectCode: "PRJ-VALID" }, businessKey: "AST-1" },
        { sourceRow: 3, values: { assetCode: "AST-2", assetName: "Device 2", projectCode: "PRJ-INVALID" }, businessKey: "AST-2" },
      ],
    };

    const validations = await validator.validate(parsedImport, mockSchema);

    expect(validations.some(v => v.code === "InvalidForeignReference" && v.value === "PRJ-INVALID")).toBe(true);
    expect(validations.some(v => v.code === "InvalidForeignReference" && v.value === "PRJ-VALID")).toBe(false);
  });
});
