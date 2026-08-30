import type {
  IBusinessCalendar,
  IBusinessCalendarRepository,
} from "../models/IBusinessCalendar";
import SlaResolverService from "../services/SlaResolverService";

export default class InMemoryBusinessCalendarRepository
implements IBusinessCalendarRepository {
  private readonly records = new Map<number, IBusinessCalendar>();
  private nextId = 1;

  public constructor(seed: readonly IBusinessCalendar[] = []) {
    seed.forEach((calendar) => {
      const saved = this.clone(calendar);
      this.records.set(saved.id, saved);
      this.nextId = Math.max(this.nextId, saved.id + 1);
    });
  }

  public async getAll(): Promise<readonly IBusinessCalendar[]> {
    return Array.from(this.records.values())
      .map((calendar) => this.clone(calendar))
      .sort((left, right) => left.code.localeCompare(right.code));
  }

  public async getById(id: number): Promise<IBusinessCalendar | undefined> {
    const calendar = this.records.get(id);
    return calendar ? this.clone(calendar) : undefined;
  }

  public async save(calendar: IBusinessCalendar): Promise<IBusinessCalendar> {
    new SlaResolverService().validateCalendar(calendar);
    const status = calendar.status || (calendar.isActive ? "Published" : "Draft");
    const saved = this.clone({
      ...calendar,
      id: calendar.id > 0 ? calendar.id : this.nextId++,
      status,
      isActive: status === "Published",
    });
    this.records.set(saved.id, saved);
    return this.clone(saved);
  }

  private clone(calendar: IBusinessCalendar): IBusinessCalendar {
    return {
      ...calendar,
      workingPeriods: calendar.workingPeriods.map((period) => ({ ...period })),
      holidays: calendar.holidays.map((holiday) => ({ ...holiday })),
      specialWorkdays: (calendar.specialWorkdays || []).map((holiday) => ({ ...holiday })),
      exceptions: calendar.exceptions?.map((exception) => ({ ...exception })),
    };
  }
}
