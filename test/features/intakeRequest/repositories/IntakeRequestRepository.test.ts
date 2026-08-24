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
});
