import ListRepository from "../../../src/core/repositories/ListRepository";
import { fetchWithRetryAndTimeout } from "../../../src/core/helper/httpHelper";

jest.mock("../../../src/core/helper/httpHelper", () => ({
  fetchWithRetryAndTimeout: jest.fn(),
}));

const mockedFetchWithRetryAndTimeout =
  fetchWithRetryAndTimeout as jest.MockedFunction<
    typeof fetchWithRetryAndTimeout
  >;

const createRepository = (): ListRepository => new ListRepository(
  { spHttpClient: {} } as never,
  "https://mock.sharepoint.com/sites/tss",
);

const spyOnConsole = () => ({
  error: jest.spyOn(console, "error").mockImplementation(() => undefined),
  log: jest.spyOn(console, "log").mockImplementation(() => undefined),
  warn: jest.spyOn(console, "warn").mockImplementation(() => undefined),
});

describe("ListRepository.ensureListItemEntityType", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    mockedFetchWithRetryAndTimeout.mockReset();
  });

  it("throws status and list context without reading or logging a non-OK tenant body", async () => {
    const tenantBody = "TENANT_SECRET_NON_OK_BODY";
    const response = {
      ok: false,
      status: 500,
      text: jest.fn().mockResolvedValue(tenantBody),
      json: jest.fn(),
    };
    mockedFetchWithRetryAndTimeout.mockResolvedValue(response as never);
    const consoleSpies = spyOnConsole();

    await expect(createRepository().ensureListItemEntityType(
      "TSS_ReportSummary",
    )).rejects.toThrow(
      "Không thể lấy thông tin ListItemEntityTypeFullName cho danh sách " +
      "TSS_ReportSummary. Mã lỗi: 500.",
    );

    expect(response.text).not.toHaveBeenCalled();
    expect(response.json).not.toHaveBeenCalled();
    expect(consoleSpies.error).not.toHaveBeenCalled();
    expect(consoleSpies.log).not.toHaveBeenCalled();
    expect(consoleSpies.warn).not.toHaveBeenCalled();
  });

  it("does not log the parsed tenant object when a successful response lacks the entity type field", async () => {
    const tenantBody = "TENANT_SECRET_MISSING_FIELD_BODY";
    const response = {
      ok: true,
      status: 200,
      text: jest.fn(),
      json: jest.fn().mockResolvedValue({
        d: { error: { message: tenantBody } },
      }),
    };
    mockedFetchWithRetryAndTimeout.mockResolvedValue(response as never);
    const consoleSpies = spyOnConsole();

    await expect(createRepository().ensureListItemEntityType(
      "TSS_ReportSummary",
    )).rejects.toThrow(
      "Danh sách \"TSS_ReportSummary\" không trả về " +
      "ListItemEntityTypeFullName.",
    );

    expect(response.text).not.toHaveBeenCalled();
    expect(response.json).toHaveBeenCalledTimes(1);
    expect(consoleSpies.error).not.toHaveBeenCalled();
    expect(consoleSpies.log).not.toHaveBeenCalled();
    expect(consoleSpies.warn).not.toHaveBeenCalled();
  });
});
