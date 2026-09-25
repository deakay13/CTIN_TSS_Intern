jest.mock("@config/EnvConfig", () => ({
  ENV_TSS_INTAKE_REQUESTS_LIST_TITLE: "TSS_IntakeRequests",
  ENV_TSS_TARGET_SITE_URL: "",
  ENV_TSS_DATA_SOURCE: "hybrid",
  ENV_TSS_INTAKE_DATA_SOURCE: "hybrid",
  ENV_TSS_INTAKE_BRIDGE_URL: "http://127.0.0.1:3301",
}));

import { ENV_TSS_INTAKE_REQUESTS_LIST_TITLE } from "../../../../src/config/EnvConfig";
import { IntakeRequestRepository } from "../../../../src/features/intakeRequest/repositories/IntakeRequestRepository";

describe("IntakeRequestRepository", () => {
  it("selects and expands the original Intake lookup for duplicate detail display", async () => {
    const repository = new IntakeRequestRepository({
      spHttpClient: {}, pageContext: { web: { absoluteUrl: "https://example.com/sites/TestSite" } },
    } as any);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] } as any);
    const getAllItems = jest.spyOn(repository, "getAllItems").mockResolvedValue([] as any);

    await (repository as any).getSharePointIntakeRequests();

    expect(getAllItems).toHaveBeenCalledWith(
      ENV_TSS_INTAKE_REQUESTS_LIST_TITLE,
      expect.objectContaining({
        select: expect.arrayContaining(["DuplicateOfIntake/Id", "DuplicateOfIntake/IntakeCode"]),
        expand: expect.arrayContaining(["DuplicateOfIntake"]),
      }),
    );
  });

  it("loads the same lookup display fields for Intake detail as for the list", async () => {
    const repository = new IntakeRequestRepository();
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] } as any);

    await repository.getIntakesByIds([19]);

    expect(getItems).toHaveBeenCalledWith(
      ENV_TSS_INTAKE_REQUESTS_LIST_TITLE,
      expect.objectContaining({
        select: expect.arrayContaining([
          "SuggestedCustomerId/CustomerCode", "SuggestedCustomerId/CustomerName",
          "SuggestedProjectId/ProjectCode",
          "SuggestedDeviceId/DeviceCode", "SuggestedDeviceId/DeviceName",
          "SuggestedSerial/DeviceCode", "SuggestedSerial/SerialNumberNormalized",
        ]),
        expand: expect.arrayContaining([
          "SuggestedCustomerId", "SuggestedProjectId", "SuggestedDeviceId", "SuggestedSerial",
        ]),
      }),
    );
  });

  describe("JSON load diagnostics", () => {
    let infoSpy: jest.SpyInstance;
    const events = () => infoSpy.mock.calls.map(([line]) => JSON.parse(String(line).replace(/^\[TSS_INTAKE\] /, "")));

    beforeEach(() => { infoSpy = jest.spyOn(console, "info").mockImplementation(() => undefined); });
    afterEach(() => { jest.restoreAllMocks(); });

    it("distinguishes unavailable sources from a successfully empty list", async () => {
      const repository = new IntakeRequestRepository();
      jest.spyOn(repository as any, "getBridgeIntakeRequests").mockRejectedValue(new Error("Failed to fetch"));
      jest.spyOn(repository as any, "getSharePointIntakeRequests").mockRejectedValue(new Error("Mã lỗi 400. MatchedTicketId does not exist"));
      await expect(repository.getIntakeRequests()).resolves.toEqual([]);
      expect(events()).toEqual(expect.arrayContaining([
        expect.objectContaining({ event: "load_complete", outcome: "unavailable", rawCount: 0 }),
        expect.objectContaining({ event: "source_fallback", from: "sharepoint", error: expect.objectContaining({ status: 400, fieldMentioned: "MatchedTicketId" }) }),
      ]));
      expect(new Set(events().map((event) => event.loadId)).size).toBe(1);

      infoSpy.mockClear();
      (repository as any).getBridgeIntakeRequests.mockResolvedValue([]);
      (repository as any).getSharePointIntakeRequests.mockResolvedValue([]);
      await repository.getIntakeRequests();
      expect(events()).toEqual(expect.arrayContaining([
        expect.objectContaining({ event: "load_complete", outcome: "success", rawCount: 0 }),
      ]));
    });

    it("shows that filtering hid a loaded email without exposing message content", async () => {
      const repository = new IntakeRequestRepository();
      jest.spyOn(repository as any, "getBridgeIntakeRequests").mockRejectedValue(new Error("Failed to fetch"));
      jest.spyOn(repository as any, "getSharePointIntakeRequests").mockResolvedValue([
        { id: 1, source: "Email", sourceType: "Email", status: "New", subject: "Private subject", senderEmail: "private@example.com", receivedAt: "2026-09-08" },
      ]);
      const data = await repository.getIntakeRequests({ source: "Hotline" });
      expect(data).toEqual([]);
      expect(events()).toEqual(expect.arrayContaining([
        expect.objectContaining({ event: "load_complete", outcome: "partial", rawCount: 1, emailCount: 1, filteredCount: 0 }),
      ]));
      expect(JSON.stringify(events())).not.toMatch(/Private subject|private@example.com/);
    });

    it("logs effective site and a real SharePoint query failure before fallback handles it", async () => {
      const repository = new IntakeRequestRepository({
        spHttpClient: {}, pageContext: { web: { absoluteUrl: "https://example.com/sites/TestSite" } },
      } as any);
      jest.spyOn(repository as any, "getBridgeIntakeRequests").mockResolvedValue([]);
      jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] } as any);
      jest.spyOn(repository, "getAllItems").mockRejectedValue(new Error('Mã lỗi 400. {"error":{"code":"-1, Microsoft.SharePoint.SPException","message":"MatchedTicketId does not exist"}}'));
      await repository.getIntakeRequests();
      expect(events()).toEqual(expect.arrayContaining([
        expect.objectContaining({ event: "load_start", targetSiteUrl: "https://example.com/sites/TestSite", listTitle: "TSS_IntakeRequests" }),
        expect.objectContaining({ event: "source_complete", source: "sharepoint", outcome: "error", error: expect.objectContaining({ status: 400, fieldMentioned: "MatchedTicketId" }) }),
      ]));
    });
  });

  it("adds an abort signal when calling the optional Intake bridge", async () => {
    const repository = new IntakeRequestRepository();
    const fetchSpy = jest.spyOn(global, "fetch").mockRejectedValue(new Error("Bridge unavailable"));

    await expect((repository as any).getBridgeIntakeRequests()).rejects.toThrow("Bridge unavailable");

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining("/api/intake/requests"),
      expect.objectContaining({ signal: expect.any(Object) }),
    );
    fetchSpy.mockRestore();
  });

  it("stops waiting for an unavailable Intake bridge after the configured timeout", async () => {
    jest.useFakeTimers();
    const repository = new IntakeRequestRepository();
    const fetchSpy = jest.spyOn(global, "fetch").mockImplementation(((_input: any, init?: any) => (
      new Promise((_resolve, reject) => {
        init.signal.addEventListener("abort", () => reject(new Error("Bridge request aborted")));
      })
    )) as any);

    const request = (repository as any).getBridgeIntakeRequests();
    jest.advanceTimersByTime(750);

    await expect(request).rejects.toThrow("Bridge request aborted");

    fetchSpy.mockRestore();
    jest.useRealTimers();
  });

  it("does not put customer, project, or serial display values into lookup filters", async () => {
    const repository = new IntakeRequestRepository();
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] } as any);

    await repository.checkDuplicateIntake({
      source: "Hotline",
      subject: "Mất kết nối đến NCS5501XXX",
      suggestedCustomerId: "CPT",
      suggestedProjectId: "DA-CPT",
      suggestedSerial: "FOX2422PBJ8",
    });

    expect(getItems).toHaveBeenCalledWith(
      ENV_TSS_INTAKE_REQUESTS_LIST_TITLE,
      expect.objectContaining({
        filter: "SourceType eq 'Hotline' and Subject eq 'Mất kết nối đến NCS5501XXX'",
        top: 1,
      }),
    );
  });

  it("keeps the SuggestedSerial lookup filter when the payload contains a valid lookup ID", async () => {
    const repository = new IntakeRequestRepository();
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] } as any);

    await repository.checkDuplicateIntake({
      source: "Hotline",
      subject: "Mất kết nối đến NCS5501XXX",
      suggestedSerial: "FOX2422PBJ8",
      suggestedCustomerRawId: 12,
      suggestedProjectRawId: 34,
      suggestedSerialRawId: 56,
    });

    expect(getItems).toHaveBeenCalledWith(
      ENV_TSS_INTAKE_REQUESTS_LIST_TITLE,
      expect.objectContaining({
        filter: "SourceType eq 'Hotline' and Subject eq 'Mất kết nối đến NCS5501XXX' and SuggestedCustomerIdId eq 12 and SuggestedProjectIdId eq 34 and SuggestedSerialId eq 56",
        top: 1,
      }),
    );
  });

  it("does not merge separate records from the same sender when a message ID is missing", () => {
    const repository = new IntakeRequestRepository();
    const base = {
      intakeCode: "",
      requestNumber: "",
      sourceType: "Email",
      source: "Email",
      senderName: "Tran Van Hieu",
      senderEmail: "hieutv@ctin.vn",
      subject: "RE: Same request",
      bodyOriginal: "",
      content: "",
      receivedAt: "2026-08-25T16:00:00Z",
      status: "New",
    };

    const merged = (repository as any).mergeIntakeRequests([], [
      { ...base, id: 152, recordOrigin: "sharepoint" },
      { ...base, id: 153, recordOrigin: "sharepoint", receivedAt: "2026-08-25T16:01:00Z" },
    ]);

    expect(merged.map((item: any) => item.id).sort()).toEqual([152, 153]);
  });

  it("uses the source message ID as the only duplicate key for an email", async () => {
    const repository = new IntakeRequestRepository();
    const getItems = jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce({ items: [] } as any);

    const duplicate = await repository.checkDuplicateIntake({
      source: "Email",
      sourceMessageId: "message-153",
      subject: "RE: Same request",
      senderEmail: "hieutv@ctin.vn",
    });

    expect(duplicate).toBe(false);
    expect(getItems).toHaveBeenCalledTimes(1);
    expect(getItems).toHaveBeenCalledWith(
      ENV_TSS_INTAKE_REQUESTS_LIST_TITLE,
      expect.objectContaining({
        filter: "SourceMessageId eq 'message-153'",
        top: 1,
      }),
    );
  });

  it("does not guess duplicate for an email without a stable identity", async () => {
    const repository = new IntakeRequestRepository();
    const getItems = jest.spyOn(repository, "getItems");

    const duplicate = await repository.checkDuplicateIntake({
      source: "Email",
      subject: "RE: Same request",
      senderEmail: "hieutv@ctin.vn",
    });

    expect(duplicate).toBe(false);
    expect(getItems).not.toHaveBeenCalled();
  });
});
