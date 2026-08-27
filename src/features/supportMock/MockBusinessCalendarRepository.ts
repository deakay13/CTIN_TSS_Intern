import type {
  IBusinessCalendar,
  IBusinessCalendarRepository,
} from "@features/supportSla";

import MockJsonStore, { type IKeyValueStore } from "./MockJsonStore";

const STORAGE_KEY = "ctin-tss:mock-business-calendars:v1";

const cloneCalendar = (calendar: IBusinessCalendar): IBusinessCalendar => ({
  ...calendar,
  workingPeriods: calendar.workingPeriods.map((period) => ({ ...period })),
  holidays: calendar.holidays.map((holiday) => ({ ...holiday })),
  specialWorkdays: (calendar.specialWorkdays || []).map((holiday) => ({ ...holiday })),
  exceptions: calendar.exceptions?.map((exception) => ({ ...exception })),
});

export default class MockBusinessCalendarRepository implements IBusinessCalendarRepository {
  private readonly store: MockJsonStore<IBusinessCalendar[]>;

  public constructor(
    storage: IKeyValueStore,
    seedCalendars: readonly IBusinessCalendar[],
  ) {
    this.store = new MockJsonStore(storage, STORAGE_KEY, () => seedCalendars.map(cloneCalendar));
  }

  public async getAll(): Promise<readonly IBusinessCalendar[]> {
    return this.store.read().map(cloneCalendar);
  }

  public async getById(id: number): Promise<IBusinessCalendar | undefined> {
    const calendar = this.store.read().find((item) => item.id === id);
    return calendar ? cloneCalendar(calendar) : undefined;
  }

  public async save(calendar: IBusinessCalendar): Promise<IBusinessCalendar> {
    const calendars = this.store.read();
    const index = calendars.findIndex((item) => item.id === calendar.id);
    const saved = cloneCalendar(calendar);
    if (index < 0) calendars.push(saved);
    else calendars[index] = saved;
    this.store.write(calendars);
    return cloneCalendar(saved);
  }
}
