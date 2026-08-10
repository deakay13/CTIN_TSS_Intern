import { SharePointAuthorizedTicketQueryGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointAuthorizedTicketQueryGateway";
import { SharePointTicketAccessGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketAccessGateway";
import type { ITicketActor } from "@features/tickets/contracts/ITicketContracts";
import type { ITicketRuntimeAccess } from "@features/tickets/contracts/TicketAuthorization";
import type { EffectiveDataScopeExpression } from "@features/supportAccess/domain/models";

const actor: ITicketActor = {
  userId: "engineer@ctin.vn",
  email: "engineer@ctin.vn",
  roles: [],
};

const scope = (regions: readonly string[]): EffectiveDataScopeExpression => ({
  isSystemAdmin: false,
  all: false,
  keyedScopes: { Region: [...regions] },
  dynamicScopes: [],
  sources: [],
  issues: [],
});

const context = {
  pageContext: {
    web: { absoluteUrl: "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat" },
  },
  spHttpClient: {},
} as any;

const runtimeAccess = (effectiveScope: EffectiveDataScopeExpression): ITicketRuntimeAccess => ({
  snapshot: {
    principalEmail: actor.email,
    resolvedAt: Date.now(),
    decisions: {
      "ticket.read": {
        action: "ticket.read",
        allowed: true,
        decision: "granted",
        effectiveScope,
        sources: [],
        issues: [],
      },
    },
  },
} as unknown as ITicketRuntimeAccess);

describe("SharePointAuthorizedTicketQueryGateway", () => {
  it("loads tickets for Region All without resolving a literal All customer region", async () => {
    const effectiveScope = scope([" All "]);
    const access = {
      getRuntimeAccess: jest.fn().mockResolvedValue({
        snapshot: {
          decisions: {
            "ticket.read": {
              allowed: true,
              issues: [],
              effectiveScope,
            },
          },
        },
      }),
    };
    const gateway = new SharePointAuthorizedTicketQueryGateway(context, access as any);
    const getItems = jest.spyOn(gateway, "getItems").mockResolvedValue({
      items: [{
        Id: 101,
        TicketCode: "TKT-00101",
        Subject: "Mất kết nối mạng",
        Status: "New",
        Channel: "Portal",
        CustomerId: { Id: 11, CustomerCode: "CTIN" },
        CustomerIdId: 11,
        ProjectId: { Id: 21, ProjectCode: "PRJ-NET" },
        ProjectIdId: 21,
        Created: "2026-08-10T01:00:00.000Z",
      }],
    } as any);

    const result = await gateway.listReadablePage(actor, { page: 1, pageSize: 100 });

    expect(result.items).toHaveLength(1);
    expect(result.items[0].ticketCode).toBe("TKT-00101");
    expect(getItems).toHaveBeenCalledTimes(1);
    expect(getItems).toHaveBeenCalledWith(
      "TSS_Tickets",
      expect.objectContaining({ filter: "CustomerIdId gt 0" }),
    );
  });
});

describe("SharePointTicketAccessGateway", () => {
  it("allows a Ticket resource from any region for Region All", async () => {
    const gateway = new SharePointTicketAccessGateway(context);
    jest.spyOn(gateway, "getRuntimeAccess").mockResolvedValue(runtimeAccess(scope(["All"])));

    await expect(gateway.canPerform(
      actor,
      { id: 101, regionKey: "North", customerKey: "CTIN" },
      "ticket.read",
    )).resolves.toBe(true);
  });

  it("keeps a concrete region scope restricted", async () => {
    const gateway = new SharePointTicketAccessGateway(context);
    jest.spyOn(gateway, "getRuntimeAccess").mockResolvedValue(runtimeAccess(scope(["North"])));

    await expect(gateway.canPerform(
      actor,
      { id: 101, regionKey: "South", customerKey: "CTIN" },
      "ticket.read",
    )).resolves.toBe(false);
  });

  it("fails closed for Region All when the resource has no region binding", async () => {
    const gateway = new SharePointTicketAccessGateway(context);
    jest.spyOn(gateway, "getRuntimeAccess").mockResolvedValue(runtimeAccess(scope(["All"])));

    await expect(gateway.canPerform(
      actor,
      { id: 102 },
      "ticket.read",
    )).resolves.toBe(false);
  });
});
