import * as fs from "fs";
import * as path from "path";
import Ajv from "ajv";

import {
  COMMUNICATION_ADDRESS_SOURCES,
  TICKET_COMMUNICATION_ARCHIVE_STATUSES,
  TICKET_COMMUNICATION_AUDIENCES,
  TICKET_COMMUNICATION_DELIVERY_STATUSES,
  TICKET_COMMUNICATION_DIRECTIONS,
  TICKET_COMMUNICATION_THREAD_STATUSES,
} from "@features/ticketCommunication/contracts/TicketCommunicationContracts";

describe("Ticket Communication contracts", () => {
  it("keeps the approved domain value sets stable", () => {
    expect(TICKET_COMMUNICATION_AUDIENCES).toEqual(["Customer", "Vendor"]);
    expect(TICKET_COMMUNICATION_DIRECTIONS).toEqual(["Inbound", "Outbound"]);
    expect(TICKET_COMMUNICATION_THREAD_STATUSES).toEqual(["Draft", "Active", "Closed", "Error"]);
    expect(TICKET_COMMUNICATION_DELIVERY_STATUSES).toEqual(["Received", "Pending", "Processing", "Sent", "Failed", "DeadLetter"]);
    expect(TICKET_COMMUNICATION_ARCHIVE_STATUSES).toEqual(["Pending", "Succeeded", "Failed"]);
    expect(COMMUNICATION_ADDRESS_SOURCES).toEqual(["Profile", "TicketRequester", "InboundCarryForward", "Manual"]);
  });

  it("keeps the protected dispatch command identifier-only and audience-safe", () => {
    const schema = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "docs/integrations/tkt-communication-command.schema.json"), "utf8"));
    const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
    const customer: Record<string, unknown> = {
      contractVersion: "1.0",
      operation: "SendOutbound",
      idempotencyKey: "op-1",
      messageKey: "MSG-1",
      threadKey: "TKT-1-CUSTOMER",
      audience: "Customer",
      correlationId: "corr-1",
    };
    expect(validate(customer)).toBe(true);
    expect(validate({ ...customer, contractVersion: "2.0" })).toBe(false);
    expect(validate({ ...customer, idempotencyKey: undefined })).toBe(false);
    expect(validate({ ...customer, fromAddress: "override@ctin.vn" })).toBe(false);
    expect(validate({ ...customer, bodyHtml: "<p>Nội dung</p>" })).toBe(false);
    expect(validate({ ...customer, senderProfileId: 3 })).toBe(false);
    expect(validate({ ...customer, audience: "Vendor", threadKey: "TKT-1-VENDOR-8", senderProfileId: 3 })).toBe(true);
  });

  it("keeps message schemas metadata-only", () => {
    const sources = [
      "docs/integrations/tkt-communication-ingest.schema.json",
      "docs/integrations/tkt-communication-result.schema.json",
    ].map((file) => fs.readFileSync(path.resolve(process.cwd(), file), "utf8"));
    sources.forEach((source) => {
      expect(source).not.toMatch(/contentBytes|rawBinary|attachmentContent/i);
    });
  });
});
