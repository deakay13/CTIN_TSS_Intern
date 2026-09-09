import { validateTicketCommunicationTransportConfig } from "../../../../../src/webparts/tss/composition/ticketCommunication/TicketCommunicationTransportConfig";

describe("validateTicketCommunicationTransportConfig", () => {
  it("rejects missing or blank URL", () => {
    expect(validateTicketCommunicationTransportConfig("", "api://flow").valid).toBe(false);
    expect(validateTicketCommunicationTransportConfig("   ", "api://flow").valid).toBe(false);
  });

  it("rejects missing or blank resource", () => {
    expect(validateTicketCommunicationTransportConfig("https://flow.example", "").valid).toBe(false);
    expect(validateTicketCommunicationTransportConfig("https://flow.example", "   ").valid).toBe(false);
  });

  it("rejects malformed URL", () => {
    expect(validateTicketCommunicationTransportConfig("not-a-url", "api://flow").valid).toBe(false);
  });

  it("rejects non-HTTPS URL", () => {
    expect(validateTicketCommunicationTransportConfig("http://flow.example", "api://flow").valid).toBe(false);
  });

  it("rejects URL with embedded credentials", () => {
    expect(validateTicketCommunicationTransportConfig("https://user:pass@flow.example", "api://flow").valid).toBe(false);
  });

  it("rejects URL with fragment", () => {
    expect(validateTicketCommunicationTransportConfig("https://flow.example#fragment", "api://flow").valid).toBe(false);
  });

  it("rejects URL with signed/secret query parameters", () => {
    expect(validateTicketCommunicationTransportConfig("https://flow.example?sig=secret", "api://flow").valid).toBe(false);
    expect(validateTicketCommunicationTransportConfig("https://flow.example?Signature=secret", "api://flow").valid).toBe(false);
    expect(validateTicketCommunicationTransportConfig("https://flow.example?token=secret", "api://flow").valid).toBe(false);
    expect(validateTicketCommunicationTransportConfig("https://flow.example?access_token=secret", "api://flow").valid).toBe(false);
  });

  it("accepts valid URL and preserves query api-version and resource", () => {
    const result = validateTicketCommunicationTransportConfig("https://flow.example/api?api-version=1.0", "https://service.flow.microsoft.com/ ");
    expect(result.valid).toBe(true);
    expect(result.endpoint).toBe("https://flow.example/api?api-version=1.0");
    expect(result.resource).toBe("https://service.flow.microsoft.com/");
  });
});
