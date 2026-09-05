import type { ITicketCommunicationReadApi as RmaExpectedApi } from "../../../../../src/webparts/tss/composition/rma/RmaVendorCommunicationAdapter";
import type { ITicketCommunicationReadApi as TktReadApi } from "@features/ticketCommunication/contracts/TicketCommunicationReadApi";

describe("Ticket Communication public read API compatibility", () => {
  it("remains structurally compatible with the RMA anti-corruption adapter", () => {
    const tktApi = {} as TktReadApi;
    const rmaApi: RmaExpectedApi = tktApi;
    const roundTrip: TktReadApi = rmaApi;
    expect(roundTrip).toBe(tktApi);
    expect(Object.keys(tktApi)).toEqual([]);
  });
});
