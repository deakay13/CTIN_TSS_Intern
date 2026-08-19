export class MemoryIntakeRepository {
  constructor() {
    this.items = [];
    this.nextId = 1;
  }

  async findBySourceMessageId(sourceMessageId) {
    return this.items.find((item) => item.SourceMessageId === sourceMessageId);
  }

  async list() {
    return this.items.map((item) => ({ ...item }));
  }

  async removeById(id) {
    const numericId = Number(id);
    const index = this.items.findIndex((item) => Number(item.Id) === numericId);
    if (index < 0) return false;
    this.items.splice(index, 1);
    return true;
  }

  async create(fields) {
    const id = this.nextId;
    this.nextId += 1;
    const { Id: _id, ID: _legacyId, IntakeCode: _intakeCode, ...safeFields } = fields;
    const item = { ...safeFields, Id: id, IntakeCode: `INT-${new Date().getUTCFullYear()}-${id}` };
    this.items.push(item);
    return item;
  }
}
