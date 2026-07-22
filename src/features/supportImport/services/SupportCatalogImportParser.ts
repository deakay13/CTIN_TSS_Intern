import type {
  IImportSchema,
  IParsedImport,
  IParsedImportRecord,
  ITabularImportSource,
} from "../models/IImportSchema";

export default class SupportCatalogImportParser {
  public parse(source: ITabularImportSource, schema: IImportSchema): IParsedImport {
    const sourceColumnIndexes = this.getSourceColumnIndexes(source.columns);
    const missingSourceColumns = schema.columns
      .filter(mapping => sourceColumnIndexes[mapping.sourceColumn] === undefined)
      .map(mapping => mapping.sourceColumn);
    const records = source.rows.map((row, rowIndex) =>
      this.toRecord(row, rowIndex + 2, schema, sourceColumnIndexes),
    );

    return {
      sourceName: source.sourceName,
      entityType: schema.entityType,
      records,
      missingSourceColumns,
    };
  }

  private getSourceColumnIndexes(columns: readonly string[]): Readonly<Record<string, number>> {
    return columns.reduce<Record<string, number>>((indexes, column, index) => {
      indexes[column] = index;
      return indexes;
    }, {});
  }

  private toRecord(
    row: readonly unknown[],
    sourceRow: number,
    schema: IImportSchema,
    sourceColumnIndexes: Readonly<Record<string, number>>,
  ): IParsedImportRecord {
    const values = schema.columns.reduce<Record<string, string>>((result, mapping) => {
      const sourceIndex = sourceColumnIndexes[mapping.sourceColumn];
      result[mapping.targetField] = sourceIndex === undefined ? "" : this.toText(row[sourceIndex]);
      return result;
    }, {});

    return {
      sourceRow,
      values,
      businessKey: schema.businessKeyFields.map(field => values[field] || "").join("|").trim(),
    };
  }

  private toText(value: unknown): string {
    if (value === undefined || value === null) return "";
    if (value instanceof Date) return value.toISOString();
    return String(value).trim();
  }
}
