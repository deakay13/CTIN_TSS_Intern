import { TICKET_FIELDS } from "@features/tickets/config/ticketSharePointSchema";
import {
  mapSharePointTicket,
} from "@features/tickets/adapters/sharepointAdapter/TicketSharePointMapper";
import { serializeTicketUpdate } from "@features/tickets/adapters/sharepointAdapter/TicketSharePointSerializer";
import { FORM_RESPONSE_FIELDS } from "@features/dynamicForms/repositories/frmSharePointSchema";
import { mapFormResponseItem } from "@features/dynamicForms/repositories/mappers/formResponseMapper";
import { serializeFormResponse } from "@features/dynamicForms/repositories/serializers/formResponseSerializer";

describe("TKT–FRM SharePoint closure response mapping", () => {
  it("maps the live lower-case Lookup internal name to the TKT read model", () => {
    const ticket = mapSharePointTicket({
      [TICKET_FIELDS.id]: 10,
      [TICKET_FIELDS.ticketNumber]: "TKT-10",
      [TICKET_FIELDS.subject]: "Network issue",
      [TICKET_FIELDS.source]: "Manual",
      [TICKET_FIELDS.status]: "InProgress",
      [TICKET_FIELDS.customerLookup]: { Id: 1, CustomerCode: "CUS-01" },
      [TICKET_FIELDS.projectLookup]: { Id: 2, ProjectCode: "PRJ-02" },
      [TICKET_FIELDS.severityLookup]: { Id: 3, SeverityCode: "SVRT-01" },
      [TICKET_FIELDS.closureFormResponseLookup]: { Id: 55 },
      [TICKET_FIELDS.createdAt]: "2026-08-07T00:00:00.000Z",
    });

    expect(ticket.closureFormResponseId).toBe(55);
    expect(ticket.severityCode).toBe("SVRT-01");
    expect(ticket.customerSnapshot?.code).toBe("CUS-01");
    expect(ticket.projectSnapshot?.code).toBe("PRJ-02");
  });

  it("serializes the generated SharePoint Lookup ID property", () => {
    expect(serializeTicketUpdate({ closureFormResponseId: 55 })).toEqual({
      [TICKET_FIELDS.closureFormResponseLookupId]: 55,
    });
  });

  it("keeps the FRM TicketId Lookup expanded and response identity authoritative", () => {
    const response = mapFormResponseItem({
      [FORM_RESPONSE_FIELDS.id]: 55,
      [FORM_RESPONSE_FIELDS.title]: "Ticket #10 - FRM-RESOLVE_2",
      [FORM_RESPONSE_FIELDS.created]: "2026-08-07T00:00:00.000Z",
      [FORM_RESPONSE_FIELDS.ticketId]: { Id: 10, TicketCode: "TKT-10" },
      [FORM_RESPONSE_FIELDS.templateCodeVersion]: "FRM-RESOLVE_2",
      [FORM_RESPONSE_FIELDS.responseJson]: JSON.stringify({
        schemaVersion: 2,
        template: {
          templateCode: "FRM-RESOLVE",
          version: 2,
          revisionLabel: "2.0",
          action: "Resolve",
          fields: [],
        },
        answers: { Evidence: "Fixed" },
      }),
      [FORM_RESPONSE_FIELDS.responseSummary]: "Evidence: Fixed",
    });

    expect(response.id).toBe("55");
    expect(response.ticketId).toBe(10);
    expect(serializeFormResponse({
      ...response,
      id: "",
    })[FORM_RESPONSE_FIELDS.title]).toBe("Ticket #10 - FRM-RESOLVE_2");
  });
});
