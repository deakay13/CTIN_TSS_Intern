import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { IReportExportDatasetPort } from "../domain/models/ReportExport";
import SharePointReportSavedViewRepository from "../repositories/SharePointReportSavedViewRepository";
import ReportCsvWriter from "./ReportCsvWriter";
import ReportExcelWriter from "./ReportExcelWriter";
import ReportExportService, { type ReportExportPermissionAssertion } from "./ReportExportService";
import ReportFilterOptionService from "./ReportFilterOptionService";
import ReportQueryService from "./ReportQueryService";
import ReportSavedViewSerializer from "./ReportSavedViewSerializer";
import ReportSavedViewService from "./ReportSavedViewService";

export interface IReportPhase3Services {
  readonly savedViews: ReportSavedViewService;
  readonly export: ReportExportService;
}

export interface ICreateReportPhase3ServicesOptions {
  readonly context: WebPartContext;
  readonly query: ReportQueryService;
  readonly filterOptions: ReportFilterOptionService;
  readonly dataset: IReportExportDatasetPort;
  readonly assertExportAllowed: ReportExportPermissionAssertion;
  readonly maximumSynchronousRows: number | undefined;
  readonly clock?: () => Date;
}

export const createReportPhase3Services = ({
  context,
  query,
  filterOptions,
  dataset,
  assertExportAllowed,
  maximumSynchronousRows,
  clock,
}: ICreateReportPhase3ServicesOptions): IReportPhase3Services => {
  const savedViewRepository = new SharePointReportSavedViewRepository(context);
  const csvWriter = new ReportCsvWriter(clock);
  const excelWriter = new ReportExcelWriter(clock);

  return {
    savedViews: new ReportSavedViewService(
      savedViewRepository,
      new ReportSavedViewSerializer(query, filterOptions),
    ),
    export: new ReportExportService(
      dataset,
      csvWriter,
      excelWriter,
      assertExportAllowed,
      maximumSynchronousRows,
      query,
    ),
  };
};

export default createReportPhase3Services;
