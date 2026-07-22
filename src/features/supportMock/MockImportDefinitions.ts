import type { IImportSchema, ITabularImportSource } from "@features/supportImport";

interface IMockImportSeeds {
  schemas: readonly IImportSchema[];
  sources: readonly ITabularImportSource[];
}

const seeds = require("./data/importSeeds.json") as IMockImportSeeds;

export const getMockSupportImportSchemas = (): readonly IImportSchema[] =>
  seeds.schemas.map((schema) => ({
    ...schema,
    columns: schema.columns.map((column) => ({ ...column })),
    businessKeyFields: schema.businessKeyFields.slice(),
    foreignReferences: schema.foreignReferences.map((reference) => ({ ...reference })),
  }));

export const getMockSupportImportSources = (): readonly ITabularImportSource[] =>
  seeds.sources.map((source) => ({
    sourceName: source.sourceName,
    columns: source.columns.slice(),
    rows: source.rows.map((row) => row.slice()),
  }));
