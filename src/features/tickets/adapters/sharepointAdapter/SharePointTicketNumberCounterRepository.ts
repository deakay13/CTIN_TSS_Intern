import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL, ENV_TSS_TICKET_NUMBER_COUNTERS_LIST_TITLE } from "@config/EnvConfig";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketNumberCounterRepository } from "../../models/ITicketNumberCounterRepository";

interface CounterListItem {
  Id: number;
  Title: string;
  LastSequence: number;
  "@odata.etag"?: string;
  __metadata?: { etag?: string };
}

interface CounterSnapshot {
  id: number;
  lastSequence: number;
  etag: string;
}

const MAX_CONFLICT_ATTEMPTS = 5;

/**
 * Hands out unique, monotonically increasing sequence numbers per key
 * (e.g. one counter item per "TSS-YYYYMM"), backed by a dedicated SharePoint
 * list. Increments use conditional updates (IF-MATCH on the item's ETag) so
 * two concurrent callers can never receive the same value: whichever request
 * loses the race gets a SharePoint 412 and retries against the fresh value.
 *
 * Requires the `TSS_TicketNumberCounters` list (Title + Number "LastSequence")
 * with "Enforce unique values" enabled on Title — see
 * .docs/knowledge/sharepoint/TKT/ticket-numbering/.
 */
export default class SharePointTicketNumberCounterRepository extends ListRepository implements ITicketNumberCounterRepository {
  /**
   * @param resolveInitialSequence Optional — called only the first time a
   * counterKey's item is created, to seed it above whatever sequence already
   * exists for that key elsewhere (e.g. Tickets created before this counter
   * existed). Without it every new counterKey starts at 0, which collides
   * with pre-existing numbers for months that already have Tickets.
   */
  public constructor(
    context: WebPartContext,
    private readonly resolveInitialSequence?: (counterKey: string) => Promise<number>,
  ) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async incrementAndGet(counterKey: string): Promise<number> {
    let lastError: unknown;
    let existing = await this.findCounterItem(counterKey);
    for (let attempt = 0; attempt < MAX_CONFLICT_ATTEMPTS; attempt += 1) {
      if (!existing) {
        const seed = this.resolveInitialSequence ? await this.resolveInitialSequence(counterKey) : 0;
        const initialValue = Math.max(0, seed) + 1;
        try {
          await this.addItem(this.listTitle(), { Title: counterKey, LastSequence: initialValue });
          return initialValue;
        } catch (error) {
          lastError = error;
          // Another request may have created the counter item first; re-check
          // before giving up so a real permission/schema error still surfaces.
          existing = await this.findCounterItem(counterKey);
          if (!existing) throw error;
          continue;
        }
      }
      const nextValue = existing.lastSequence + 1;
      if (await this.tryUpdateCounter(existing.id, existing.etag, nextValue)) return nextValue;
      // ETag conflict: someone else incremented first. Re-read the fresh value and retry.
      existing = await this.findCounterItem(counterKey);
    }
    throw new Error(
      `Không thể cấp số thứ tự Ticket cho "${counterKey}" sau ${MAX_CONFLICT_ATTEMPTS} lần thử do xung đột đồng thời.`
      + (lastError instanceof Error ? ` Lỗi gần nhất: ${lastError.message}` : ""),
    );
  }

  public async advanceTo(counterKey: string, minimum: number): Promise<void> {
    for (let attempt = 0; attempt < MAX_CONFLICT_ATTEMPTS; attempt += 1) {
      const existing = await this.findCounterItem(counterKey);
      if (!existing || existing.lastSequence >= minimum) return;
      if (await this.tryUpdateCounter(existing.id, existing.etag, minimum)) return;
      // ETag conflict: someone else changed it concurrently. Re-read and retry.
    }
  }

  private listTitle(): string {
    return ENV_TSS_TICKET_NUMBER_COUNTERS_LIST_TITLE;
  }

  private async findCounterItem(counterKey: string): Promise<CounterSnapshot | undefined> {
    const sanitized = counterKey.replace(/'/g, "''");
    const result = await this.getItems<CounterListItem>(this.listTitle(), {
      filter: `Title eq '${sanitized}'`,
      select: ["Id", "Title", "LastSequence"],
      top: 1,
    });
    const item = result.items[0];
    if (!item) return undefined;
    const etag = this.itemEtag(item);
    if (!etag) throw new Error(`Không lấy được ETag cho counter cấp số Ticket "${counterKey}".`);
    return { id: this.toNumber(item.Id) as number, lastSequence: this.toNumber(item.LastSequence) ?? 0, etag };
  }

  private async tryUpdateCounter(id: number, etag: string, nextValue: number): Promise<boolean> {
    const entityType = await this.ensureListItemEntityType(this.listTitle());
    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      this.buildListItemEndpoint(this.listTitle(), id),
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
          "IF-MATCH": etag,
          "X-HTTP-Method": "MERGE",
        },
        body: JSON.stringify({ __metadata: { type: entityType }, LastSequence: nextValue }),
      },
    );
    if (response.status === 412) return false;
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Không thể cập nhật counter cấp số Ticket #${id}. Mã lỗi ${response.status}. ${text}`);
    }
    return true;
  }

  private itemEtag(item: CounterListItem): string | undefined {
    const direct = item["@odata.etag"];
    if (typeof direct === "string" && direct.trim()) return direct;
    const metadata = item.__metadata as { etag?: unknown } | undefined;
    if (typeof metadata?.etag === "string" && metadata.etag.trim()) return metadata.etag;
    return undefined;
  }
}
