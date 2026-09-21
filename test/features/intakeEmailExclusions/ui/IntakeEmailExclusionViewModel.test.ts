import { IntakeEmailExclusionViewModel } from "@features/intakeEmailExclusions/ui/viewModels/IntakeEmailExclusionViewModel";

describe("IntakeEmailExclusionViewModel", () => {
  it("filters by text, type, and status", async () => {
    const service = {
      list: jest.fn().mockResolvedValue([
        { id: 1, matchType: "Email", value: "ops@example.com", note: "VIP", isActive: true, normalizedKey: "Email:ops@example.com" },
        { id: 2, matchType: "Domain", value: "blocked.vn", isActive: false, normalizedKey: "Domain:blocked.vn" },
      ]),
    } as any;
    const vm = new IntakeEmailExclusionViewModel(service);
    await vm.load();
    vm.setSearchQuery("vip");
    vm.setTypeFilter("Email");
    vm.setStatusFilter("Active");

    expect(vm.filteredRules.map((item) => item.id)).toEqual([1]);
  });

  it("keeps the error and reports false when save fails", async () => {
    const service = {
      list: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockRejectedValue(new Error("Quy tắc đã tồn tại.")),
    } as any;
    const vm = new IntakeEmailExclusionViewModel(service);

    await expect(vm.save({ matchType: "Email", value: "ops@example.com", isActive: true }))
      .resolves.toBe(false);
    expect(vm.errorMessage).toBe("Quy tắc đã tồn tại.");
    expect(vm.isSaving).toBe(false);
  });
});
