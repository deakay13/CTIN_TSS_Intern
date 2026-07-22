export interface IKeyValueStore {
  get(key: string): string | undefined;
  set(key: string, value: string): unknown;
}

export default class MockJsonStore<TState> {
  public constructor(
    private readonly storage: IKeyValueStore,
    private readonly key: string,
    private readonly createSeed: () => TState,
  ) {}

  public read(): TState {
    const saved = this.storage.get(this.key);
    if (saved) return JSON.parse(saved) as TState;

    const seeded = this.createSeed();
    this.write(seeded);
    return seeded;
  }

  public write(state: TState): void {
    this.storage.set(this.key, JSON.stringify(state));
  }
}
