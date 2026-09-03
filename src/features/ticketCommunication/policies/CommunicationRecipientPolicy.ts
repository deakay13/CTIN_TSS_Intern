import type {
  ICommunicationAddress,
  TicketCommunicationAudience,
} from "../contracts/TicketCommunicationContracts";
import { TicketCommunicationError } from "../contracts/TicketCommunicationContracts";

export interface ICommunicationRecipientContext {
  readonly audience: TicketCommunicationAudience;
  readonly inputTo: readonly string[];
  readonly inputCc: readonly string[];
  readonly requesterEmail?: string;
  readonly customerDomains?: readonly string[];
  readonly customerBlockedAddresses?: readonly string[];
  readonly vendorAddresses?: readonly string[];
  readonly source: ICommunicationAddress["source"];
}

export interface ICommunicationRecipientDecision {
  readonly to: readonly ICommunicationAddress[];
  readonly cc: readonly ICommunicationAddress[];
  readonly warnings: readonly string[];
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class CommunicationRecipientPolicy {
  public evaluate(input: ICommunicationRecipientContext): ICommunicationRecipientDecision {
    const to = this.normalize(input.inputTo, input.source);
    const toSet = new Set(to.map((item) => item.address));
    const cc = this.normalize(input.inputCc, input.source).filter((item) => !toSet.has(item.address));
    if (!to.length) {
      throw new TicketCommunicationError("TKT_COMM_RECIPIENT_INVALID", "Cần có ít nhất một người nhận To hợp lệ.");
    }

    const all = [...to, ...cc].map((item) => item.address);
    const vendorSet = this.set(input.vendorAddresses);
    const customerSet = this.set([input.requesterEmail || "", ...(input.customerBlockedAddresses || [])]);
    if (input.audience === "Customer" && all.some((address) => vendorSet.has(address))) {
      throw new TicketCommunicationError("TKT_COMM_AUDIENCE_MIXED", "Không được trộn người nhận hãng vào luồng Khách hàng.");
    }
    if (input.audience === "Vendor" && all.some((address) => customerSet.has(address))) {
      throw new TicketCommunicationError("TKT_COMM_AUDIENCE_MIXED", "Không được trộn người nhận khách hàng vào luồng Hãng.");
    }

    const expectedDomains = this.set(input.customerDomains);
    const warnings = input.audience === "Customer" && expectedDomains.size
      ? all.filter((address) => !expectedDomains.has(address.split("@")[1])).map((address) => `Địa chỉ ${address} nằm ngoài miền khách hàng đã biết.`)
      : [];
    return { to, cc, warnings };
  }

  public normalize(values: readonly string[], source: ICommunicationAddress["source"]): ICommunicationAddress[] {
    const seen = new Set<string>();
    return values.reduce<ICommunicationAddress[]>((result, raw) => {
      const address = String(raw || "").trim().toLowerCase();
      if (!address || seen.has(address)) return result;
      if (!EMAIL_PATTERN.test(address)) {
        throw new TicketCommunicationError("TKT_COMM_RECIPIENT_INVALID", `Địa chỉ email không hợp lệ: ${address || "(trống)"}.`);
      }
      seen.add(address);
      result.push({ address, source });
      return result;
    }, []);
  }

  private set(values?: readonly string[]): Set<string> {
    return new Set((values || []).map((value) => value.trim().toLowerCase()).filter(Boolean));
  }
}
