import ReportSourceDataBroker from "../../../../src/features/reporting/services/ReportSourceDataBroker";
import type { ILoadReportSourceRequest, IReportSourceData, IReportWorkBudgetPort } from "../../../../src/features/reporting/repositories/interfaces/IReportRepository";
import type { IReportDataScopeQuery } from "../../../../src/features/reporting/domain/policies/ReportDataScopeQueryPolicy";
import { completeDataQuality, emptyQuarantineEvidence, resolvedFilter } from "../helpers/reportPhase2Fixtures";

const source: IReportSourceData = {
  tickets: [],
  ticketSla: [],
  slaEvents: [],
  statusActivities: [],
  dataQuality: completeDataQuality(0),
  quarantineEvidence: emptyQuarantineEvidence(),
};

const scope: IReportDataScopeQuery = { all: true, customerIds: [], projectIds: [], teamIds: [], participantTicketIds: [] };
const budget = (): IReportWorkBudgetPort => ({
  consumeTickets: jest.fn(),
  consumeRelated: jest.fn(),
  assertActive: jest.fn(),
});
const request = (overrides: Partial<ILoadReportSourceRequest> = {}): ILoadReportSourceRequest => ({
  fromInclusiveUtc: "2026-07-01T00:00:00.000Z",
  toExclusiveUtc: "2026-08-01T00:00:00.000Z",
  buildStartedAtUtc: "2026-08-15T00:00:00.000Z",
  filter: resolvedFilter,
  dataScope: scope,
  budget: budget(),
  ...overrides,
});

describe("ReportSourceDataBroker", () => {
  it("shares one in-flight source read for equivalent requests", async () => {
    let resolve: (value: IReportSourceData) => void = () => undefined;
    const loadSourceData = jest.fn().mockReturnValue(new Promise<IReportSourceData>((done) => { resolve = done; }));
    const broker = new ReportSourceDataBroker({ loadSourceData });
    const first = request();
    const second = request({ buildStartedAtUtc: "2026-08-15T00:00:01.000Z", budget: budget() });

    const firstResult = broker.loadSourceData(first);
    const secondResult = broker.loadSourceData(second);
    expect(loadSourceData).toHaveBeenCalledTimes(1);
    resolve(source);

    await expect(firstResult).resolves.toBe(source);
    await expect(secondResult).resolves.toBe(source);
    expect(first.budget.assertActive as jest.Mock).toHaveBeenCalledTimes(1);
    expect(second.budget.assertActive as jest.Mock).toHaveBeenCalledTimes(1);
    expect(loadSourceData).toHaveBeenCalledWith(expect.objectContaining({ signal: undefined }));
  });

  it("does not share reads across authorized scopes", async () => {
    const loadSourceData = jest.fn().mockResolvedValue(source);
    const broker = new ReportSourceDataBroker({ loadSourceData });
    await broker.loadSourceData(request());
    await broker.loadSourceData(request({ dataScope: { ...scope, all: false, teamIds: [7] } }));
    expect(loadSourceData).toHaveBeenCalledTimes(2);
  });

  it("reuses a completed snapshot during the short startup window", async () => {
    const loadSourceData = jest.fn().mockResolvedValue(source);
    let now = 1000;
    const broker = new ReportSourceDataBroker({ loadSourceData }, () => now);
    await broker.loadSourceData(request());
    now += 14_999;
    await broker.loadSourceData(request());
    expect(loadSourceData).toHaveBeenCalledTimes(1);
    now += 1;
    await broker.loadSourceData(request());
    expect(loadSourceData).toHaveBeenCalledTimes(2);
  });
});
