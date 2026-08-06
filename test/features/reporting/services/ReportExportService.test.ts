import type {
  IReportExportArtifact,
  IReportExportDataset,
  IReportExportDatasetPort,
  IReportExportRequest,
  IReportExportWriter,
} from "../../../../src/features/reporting/domain/models/ReportExport";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import ReportExportService from "../../../../src/features/reporting/services/ReportExportService";

const query = new ReportQueryService().createDefaultQuery(new Date("2026-08-01T10:00:00.000Z"));
const request: IReportExportRequest = { reportType: "Dashboard", query, format: "csv" };
const dataset: IReportExportDataset = {
  columns: [{ key: "ticketId", label: "Mã phiếu" }],
  rows: [{ ticketId: 1 }],
};
const artifact: IReportExportArtifact = {
  fileName: "rep-dashboard-20260801.csv", mimeType: "text/csv;charset=utf-8", bytes: new Uint8Array([1]),
};

const createDependencies = () => {
  const datasetPort: jest.Mocked<IReportExportDatasetPort> = {
    count: jest.fn().mockResolvedValue(1),
    load: jest.fn().mockResolvedValue(dataset),
  };
  const csvWriter: jest.Mocked<IReportExportWriter> = { write: jest.fn().mockResolvedValue(artifact) };
  const excelWriter: jest.Mocked<IReportExportWriter> = { write: jest.fn().mockResolvedValue(artifact) };
  const assertExportAllowed = jest.fn();
  return { datasetPort, csvWriter, excelWriter, assertExportAllowed };
};

describe("ReportExportService", () => {
  it("authorizes report.export before counting", async () => {
    const { datasetPort, csvWriter, excelWriter, assertExportAllowed } = createDependencies();
    assertExportAllowed.mockImplementation(() => { throw new Error("FORBIDDEN"); });
    const service = new ReportExportService(datasetPort, csvWriter, excelWriter, assertExportAllowed, 500);

    await expect(service.prepare(request)).rejects.toThrow("FORBIDDEN");
    expect(datasetPort.count).not.toHaveBeenCalled();
  });

  it("denies safely when the synchronous limit has not been configured", async () => {
    const { datasetPort, csvWriter, excelWriter, assertExportAllowed } = createDependencies();
    const service = new ReportExportService(datasetPort, csvWriter, excelWriter, assertExportAllowed, undefined);

    await expect(service.prepare(request)).rejects.toThrow("REPORT_EXPORT_LIMIT_UNAVAILABLE");
    expect(assertExportAllowed).toHaveBeenCalledWith("report.export");
    expect(datasetPort.count).not.toHaveBeenCalled();
  });

  it("uses the same normalized query for count and load", async () => {
    const { datasetPort, csvWriter, excelWriter, assertExportAllowed } = createDependencies();
    const service = new ReportExportService(datasetPort, csvWriter, excelWriter, assertExportAllowed, 500);
    const unnormalized: IReportExportRequest = {
      ...request,
      query: { ...query, filter: { ...query.filter, customerCodes: [" CUS-B ", "CUS-A", "CUS-B"] } },
    };

    const preparation = await service.prepare(unnormalized);
    if (preparation.kind !== "confirm") throw new Error("expected confirmation");
    await service.export(preparation.request);

    expect(datasetPort.count.mock.calls[0][0].query).toBe(datasetPort.load.mock.calls[0][0].query);
    expect(datasetPort.count.mock.calls[0][0].query.filter.customerCodes).toEqual(["CUS-A", "CUS-B"]);
  });

  it("does not load or write above the synchronous limit", async () => {
    const { datasetPort, csvWriter, excelWriter, assertExportAllowed } = createDependencies();
    datasetPort.count.mockResolvedValue(501);
    const service = new ReportExportService(datasetPort, csvWriter, excelWriter, assertExportAllowed, 500);

    await expect(service.prepare(request)).resolves.toEqual({
      kind: "narrow-filter-required", rowCount: 501, maximumSynchronousRows: 500,
    });
    expect(datasetPort.load).not.toHaveBeenCalled();
    expect(csvWriter.write).not.toHaveBeenCalled();
  });

  it("creates an immutable print payload at 1,000 rows and refuses 1,001 rows", async () => {
    const { datasetPort, csvWriter, excelWriter, assertExportAllowed } = createDependencies();
    datasetPort.count.mockResolvedValue(1000);
    const service = new ReportExportService(
      datasetPort,
      csvWriter,
      excelWriter,
      assertExportAllowed,
      1000,
      new ReportQueryService(),
      undefined,
      () => new Date("2026-08-01T10:00:00.000Z"),
    );
    const preparation = await service.prepare({ ...request, format: "print" });
    if (preparation.kind !== "confirm") throw new Error("expected confirmation");

    const result = await service.export(preparation.request);
    expect(result).toMatchObject({
      kind: "print-ready",
      rowCount: 1000,
      payload: { generatedAtIso: "2026-08-01T10:00:00.000Z", reportType: "Dashboard", rowCount: 1000 },
    });
    if (result.kind !== "print-ready") throw new Error("expected print payload");
    expect(result.payload.dataset.columns).toEqual(dataset.columns);
    expect(Object.isFrozen(result.payload)).toBe(true);
    expect(Object.isFrozen(result.payload.dataset)).toBe(true);
    expect(csvWriter.write).not.toHaveBeenCalled();
    expect(excelWriter.write).not.toHaveBeenCalled();

    datasetPort.count.mockResolvedValue(1001);
    await expect(service.prepare({ ...request, format: "print" })).resolves.toEqual({
      kind: "narrow-filter-required", rowCount: 1001, maximumSynchronousRows: 1000,
    });
    expect(datasetPort.load).toHaveBeenCalledTimes(1);
  });

  it("uses the same projected column order for CSV, Excel and print before serialization", async () => {
    const { datasetPort, csvWriter, excelWriter, assertExportAllowed } = createDependencies();
    const service = new ReportExportService(datasetPort, csvWriter, excelWriter, assertExportAllowed, 1000);
    const csvPreparation = await service.prepare({ ...request, format: "csv" });
    if (csvPreparation.kind !== "confirm") throw new Error("expected confirmation");
    await service.export(csvPreparation.request);
    const excelPreparation = await service.prepare({ ...request, format: "xlsx" });
    if (excelPreparation.kind !== "confirm") throw new Error("expected confirmation");
    await service.export(excelPreparation.request);
    const printPreparation = await service.prepare({ ...request, format: "print" });
    if (printPreparation.kind !== "confirm") throw new Error("expected confirmation");
    const print = await service.export(printPreparation.request);
    if (print.kind !== "print-ready") throw new Error("expected print payload");

    expect(csvWriter.write.mock.calls[0][1].columns.map((column) => column.key))
      .toEqual(excelWriter.write.mock.calls[0][1].columns.map((column) => column.key));
    expect(print.payload.dataset.columns.map((column) => column.key))
      .toEqual(csvWriter.write.mock.calls[0][1].columns.map((column) => column.key));
  });

  it("refuses unprepared or changed export requests without loading a partial artifact", async () => {
    const { datasetPort, csvWriter, excelWriter, assertExportAllowed } = createDependencies();
    const service = new ReportExportService(datasetPort, csvWriter, excelWriter, assertExportAllowed, 500);
    const preparation = await service.prepare(request);
    if (preparation.kind !== "confirm") throw new Error("expected confirmation");

    await expect(service.export({ ...preparation.request })).rejects.toThrow("REPORT_EXPORT_NOT_PREPARED");
    expect(datasetPort.load).not.toHaveBeenCalled();
    expect(csvWriter.write).not.toHaveBeenCalled();
  });

  it("deep-freezes the public token and executes a distinct private counted snapshot", async () => {
    const { datasetPort, csvWriter, excelWriter, assertExportAllowed } = createDependencies();
    const service = new ReportExportService(datasetPort, csvWriter, excelWriter, assertExportAllowed, 500);
    const preparation = await service.prepare(request);
    if (preparation.kind !== "confirm") throw new Error("expected confirmation");

    const exposed = preparation.request as unknown as {
      reportType: string;
      format: string;
      query: { filter: { customerCodes: string[] } };
    };
    expect(() => { exposed.reportType = "Customer"; }).toThrow();
    expect(() => { exposed.format = "xlsx"; }).toThrow();
    expect(() => { exposed.query.filter.customerCodes.push("CUS-MUTATED"); }).toThrow();

    expect(Object.isFrozen(preparation.request)).toBe(true);
    expect(Object.isFrozen(preparation.request.query)).toBe(true);
    expect(Object.isFrozen(preparation.request.query.dateRange)).toBe(true);
    expect(Object.isFrozen(preparation.request.query.filter)).toBe(true);
    Object.values(preparation.request.query.filter).forEach((values) => {
      expect(Object.isFrozen(values)).toBe(true);
    });

    await service.export(preparation.request);

    const countedQuery = datasetPort.count.mock.calls[0][0].query;
    const loadedQuery = datasetPort.load.mock.calls[0][0].query;
    expect(preparation.request.query).not.toBe(countedQuery);
    expect(countedQuery).toBe(loadedQuery);
    expect(datasetPort.load).toHaveBeenCalledWith({ reportType: "Dashboard", query }, undefined);
    expect(csvWriter.write).toHaveBeenCalledWith("Dashboard", dataset);
    expect(excelWriter.write).not.toHaveBeenCalled();
  });

  it("shares only the in-flight export and requires prepare after it settles", async () => {
    let finishLoad!: (value: IReportExportDataset) => void;
    const { datasetPort, csvWriter, excelWriter, assertExportAllowed } = createDependencies();
    datasetPort.load.mockReturnValue(new Promise((resolve) => { finishLoad = resolve; }));
    const service = new ReportExportService(datasetPort, csvWriter, excelWriter, assertExportAllowed, 500);
    const preparation = await service.prepare(request);
    if (preparation.kind !== "confirm") throw new Error("expected confirmation");

    const first = service.export(preparation.request);
    const concurrent = service.export(preparation.request);
    expect(concurrent).toBe(first);
    finishLoad(dataset);
    await first;

    expect(datasetPort.load).toHaveBeenCalledTimes(1);
    expect(csvWriter.write).toHaveBeenCalledTimes(1);
    await expect(service.export(preparation.request)).rejects.toThrow("REPORT_EXPORT_NOT_PREPARED");
  });

  it("consumes a prepared request after a failed export", async () => {
    const { datasetPort, csvWriter, excelWriter, assertExportAllowed } = createDependencies();
    datasetPort.load.mockRejectedValue(new Error("REPORT_EXPORT_LOAD_FAILED"));
    const service = new ReportExportService(datasetPort, csvWriter, excelWriter, assertExportAllowed, 500);
    const preparation = await service.prepare(request);
    if (preparation.kind !== "confirm") throw new Error("expected confirmation");

    await expect(service.export(preparation.request)).rejects.toThrow("REPORT_EXPORT_LOAD_FAILED");
    await expect(service.export(preparation.request)).rejects.toThrow("REPORT_EXPORT_NOT_PREPARED");
    expect(csvWriter.write).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid synchronous limit %s at construction",
    (limit) => {
      const { datasetPort, csvWriter, excelWriter, assertExportAllowed } = createDependencies();
      expect(() => new ReportExportService(
        datasetPort, csvWriter, excelWriter, assertExportAllowed, limit,
      )).toThrow("REPORT_EXPORT_LIMIT_INVALID");
    },
  );

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid row count %s without loading or writing",
    async (rowCount) => {
      const { datasetPort, csvWriter, excelWriter, assertExportAllowed } = createDependencies();
      datasetPort.count.mockResolvedValue(rowCount);
      const service = new ReportExportService(datasetPort, csvWriter, excelWriter, assertExportAllowed, 500);

      await expect(service.prepare(request)).rejects.toThrow("REPORT_EXPORT_COUNT_INVALID");
      expect(datasetPort.load).not.toHaveBeenCalled();
      expect(csvWriter.write).not.toHaveBeenCalled();
    },
  );

  it("propagates count failure without loading or writing", async () => {
    const { datasetPort, csvWriter, excelWriter, assertExportAllowed } = createDependencies();
    datasetPort.count.mockRejectedValue(new Error("REPORT_EXPORT_COUNT_FAILED"));
    const service = new ReportExportService(datasetPort, csvWriter, excelWriter, assertExportAllowed, 500);

    await expect(service.prepare(request)).rejects.toThrow("REPORT_EXPORT_COUNT_FAILED");
    expect(datasetPort.load).not.toHaveBeenCalled();
    expect(csvWriter.write).not.toHaveBeenCalled();
  });

  it("dispatches xlsx only to the Excel writer", async () => {
    const { datasetPort, csvWriter, excelWriter, assertExportAllowed } = createDependencies();
    const service = new ReportExportService(datasetPort, csvWriter, excelWriter, assertExportAllowed, 500);
    const preparation = await service.prepare({ ...request, format: "xlsx" });
    if (preparation.kind !== "confirm") throw new Error("expected confirmation");

    await service.export(preparation.request);

    expect(excelWriter.write).toHaveBeenCalledWith("Dashboard", dataset);
    expect(csvWriter.write).not.toHaveBeenCalled();
  });

  it("does not load when already aborted and does not write when aborted during load", async () => {
    const { datasetPort, csvWriter, excelWriter, assertExportAllowed } = createDependencies();
    const service = new ReportExportService(datasetPort, csvWriter, excelWriter, assertExportAllowed, 500);
    const firstPreparation = await service.prepare(request);
    if (firstPreparation.kind !== "confirm") throw new Error("expected confirmation");

    await expect(service.export(firstPreparation.request, { aborted: true } as AbortSignal))
      .rejects.toMatchObject({ name: "AbortError" });
    expect(datasetPort.load).not.toHaveBeenCalled();

    const secondPreparation = await service.prepare(request);
    if (secondPreparation.kind !== "confirm") throw new Error("expected confirmation");
    const signal = { aborted: false };
    datasetPort.load.mockImplementation(async () => {
      signal.aborted = true;
      return dataset;
    });
    await expect(service.export(secondPreparation.request, signal as AbortSignal))
      .rejects.toMatchObject({ name: "AbortError" });
    expect(csvWriter.write).not.toHaveBeenCalled();
    expect(excelWriter.write).not.toHaveBeenCalled();
  });
});
