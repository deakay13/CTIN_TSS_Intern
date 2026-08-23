import { ENV_TSS_INTAKE_REQUESTS_LIST_TITLE } from "../../../../src/config/EnvConfig";
import { IntakeRequestRepository } from "../../../../src/features/intakeRequest/repositories/IntakeRequestRepository";

describe("IntakeRequestRepository", () => {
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
