import type {
  IReportExportAdditionalSheet,
  IReportExportColumn,
  IReportExportDataset,
} from "../models/ReportExport";
import {
  createNotEvaluatedReportDataQuality,
  readReportDataQuality,
} from "../models/ReportDataQuality";

export class ReportExportPolicy {
  public project(dataset: IReportExportDataset): IReportExportDataset {
    if (!dataset || !Array.isArray(dataset.columns) || !Array.isArray(dataset.rows) ||
      (dataset.metadata !== undefined && typeof dataset.metadata !== "string") ||
      (dataset.additionalSheets !== undefined && !Array.isArray(dataset.additionalSheets))) {
      this.throwInvalidDataset();
    }
    const projected = this.projectSheet(dataset.columns, dataset.rows);
    return {
      ...projected,
      ...(dataset.metadata === undefined ? {} : { metadata: this.neutralizeFormula(dataset.metadata) }),
      ...(dataset.additionalSheets === undefined ? {} : {
        additionalSheets: dataset.additionalSheets.map((sheet) => this.projectAdditionalSheet(sheet)),
      }),
      dataQuality: dataset.dataQuality === undefined
        ? createNotEvaluatedReportDataQuality()
        : readReportDataQuality(dataset.dataQuality),
    };
  }

  private projectAdditionalSheet(sheet: IReportExportAdditionalSheet): IReportExportAdditionalSheet {
    if (!sheet || typeof sheet.name !== "string" || sheet.name.trim().length === 0 ||
      typeof sheet.title !== "string" || sheet.title.trim().length === 0 ||
      (sheet.metadata !== undefined && typeof sheet.metadata !== "string") ||
      (sheet.kind !== undefined && sheet.kind !== "detail" && sheet.kind !== "summary") ||
      !Array.isArray(sheet.columns) || !Array.isArray(sheet.rows)) {
      this.throwInvalidDataset();
    }
    const projected = this.projectSheet(sheet.columns, sheet.rows);
    return {
      name: sheet.name,
      title: this.neutralizeFormula(sheet.title),
      ...(sheet.metadata === undefined ? {} : { metadata: this.neutralizeFormula(sheet.metadata) }),
      ...(sheet.kind === undefined ? {} : { kind: sheet.kind }),
      ...projected,
      dataQuality: sheet.dataQuality === undefined
        ? createNotEvaluatedReportDataQuality()
        : readReportDataQuality(sheet.dataQuality),
    };
  }

  private projectSheet(
    sourceColumns: readonly IReportExportColumn[],
    sourceRows: readonly Readonly<Record<string, unknown>>[],
  ): Pick<IReportExportDataset, "columns" | "rows"> {
    const keys = new Set<string>();
    const columns = sourceColumns.map((column) => {
      if (!column || typeof column.key !== "string" || column.key.trim().length === 0 ||
        typeof column.label !== "string" || keys.has(column.key)) {
        this.throwInvalidDataset();
      }
      keys.add(column.key);
      return {
        key: column.key,
        label: this.neutralizeFormula(column.label),
      } as IReportExportColumn;
    });

    return {
      columns,
      rows: sourceRows.map((row) => this.projectRow(row, columns.map((column) => column.key), keys)),
    };
  }

  private projectRow(
    row: Readonly<Record<string, unknown>>,
    columnKeys: readonly string[],
    declaredKeys: ReadonlySet<string>,
  ): Readonly<Record<string, string | number | boolean>> {
    if (!row || typeof row !== "object" || Array.isArray(row)) this.throwInvalidDataset();

    Object.keys(row).forEach((key) => {
      if (!declaredKeys.has(key)) this.throwInvalidDataset();
    });

    return columnKeys.reduce<Record<string, string | number | boolean>>((projected, key) => {
      if (!Object.prototype.hasOwnProperty.call(row, key)) this.throwInvalidDataset();
      const value = row[key];
      if (value === null) {
        projected[key] = "";
      } else if (typeof value === "string") {
        projected[key] = this.neutralizeFormula(value);
      } else if (typeof value === "number" && Number.isFinite(value)) {
        projected[key] = value;
      } else if (typeof value === "boolean") {
        projected[key] = value;
      } else {
        this.throwInvalidDataset();
      }
      return projected;
    }, {});
  }

  private neutralizeFormula(value: string): string {
    return /^[\x00-\x20\x7f]*[=+\-@]/.test(value) ? `'${value}` : value;
  }

  private throwInvalidDataset(): never {
    throw new Error("INVALID_REPORT_EXPORT_DATASET");
  }
}

export default ReportExportPolicy;
