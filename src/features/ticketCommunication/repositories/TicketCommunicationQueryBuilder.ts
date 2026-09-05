export class TicketCommunicationQueryBuilder {
  public byNumberLookup(field: string, id: number): string {
    if (!Number.isInteger(id) || id <= 0) throw new Error(`Giá trị ${field} không hợp lệ.`);
    return `${field}Id eq ${id}`;
  }

  public byText(field: string, value: string): string {
    const normalized = String(value || "").trim();
    if (!normalized) throw new Error(`Giá trị ${field} không được trống.`);
    return `${field} eq '${normalized.replace(/'/g, "''")}'`;
  }

  public and(...filters: Array<string | undefined>): string | undefined {
    const present = filters.filter((filter): filter is string => Boolean(filter));
    return present.length ? present.join(" and ") : undefined;
  }

  public pageSize(value?: number, fallback: number = 50): number {
    return Math.min(Math.max(Math.floor(value || fallback), 1), 200);
  }
}
