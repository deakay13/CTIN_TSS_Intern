import type {
  IReportExportColumn,
  IReportExportDataset,
} from "../models/ReportExport";
import { readReportDataQuality } from "../models/ReportDataQuality";

export class ReportExportPolicy {
  public project(dataset: IReportExportDataset): IReportExportDataset {
    if (!dataset || !Array.isArray(dataset.columns) || !Array.isArray(dataset.rows)) {
      this.throwInvalidDataset();
    }

    const keys = new Set<string>();
    const columns = dataset.columns.map((column) => {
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
      rows: dataset.rows.map((row) => this.projectRow(row, columns.map((column) => column.key), keys)),
      dataQuality: readReportDataQuality(dataset.dataQuality),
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
