import { getTicketCreateRequester, validateTicketCreateInput } from "@features/tickets/services/policies/TicketCreateInputPolicy";

const command = (overrides: any = {}) => ({ subject: "Issue", description: "Detail", ticketType: "Incident", priority: "Normal", source: "Portal", requesterEmail: "User@ctin.vn", ...overrides });

describe("TicketCreateInputPolicy", () => {
  it("normalizes requester identity after accepting a valid command", () => {
    expect(validateTicketCreateInput(command())).toBeUndefined();
    expect(getTicketCreateRequester(command())).toEqual({ email: "user@ctin.vn", name: "" });
  });
  it("keeps the Email-channel requester constraint", () => {
    expect(validateTicketCreateInput(command({ source: "Email", requesterEmail: "" }))).toBe("Requester email or requester name is required.");
  });
});
