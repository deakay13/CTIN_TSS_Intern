import {
  assertActiveParent,
  assertCanDeactivate,
  assertUniqueCode,
} from "@features/supportOrganization/domain/policies/AdmTaxonomyPolicy";
import type {
  IAdmDomain,
  IAdmSpecialization,
  IAdmTechnology,
} from "@features/supportOrganization/domain/models/AdmTaxonomy";

const domains: readonly IAdmDomain[] = [
  { id: 1, code: "SYS", title: "Hạ tầng hệ thống", englishName: "System infrastructure", description: "", sortOrder: 1, isActive: true },
  { id: 2, code: "LEGACY", title: "Hệ thống cũ", description: "", sortOrder: 2, isActive: false },
];

const specializations: readonly IAdmSpecialization[] = [
  { id: 11, code: "SYS-SRV", title: "Máy chủ", description: "", sortOrder: 1, isActive: true, domainId: 1, domainTitle: "Hạ tầng hệ thống" },
  { id: 12, code: "LEGACY-APP", title: "Ứng dụng cũ", description: "", sortOrder: 2, isActive: false, domainId: 2, domainTitle: "Hệ thống cũ" },
];

const technologies: readonly IAdmTechnology[] = [
  { id: 21, code: "SYS-SRV-LINUX", title: "Linux", description: "", sortOrder: 1, isActive: true, specializationId: 11, specializationTitle: "Máy chủ" },
];

describe("AdmTaxonomyPolicy", () => {
  it("checks codes without case or surrounding whitespace", () => {
    expect(() => assertUniqueCode(" sys ", domains, "Lĩnh vực")).toThrow("Mã Lĩnh vực đã tồn tại");
    expect(() => assertUniqueCode("sys", domains, "Lĩnh vực", 1)).not.toThrow();
  });

  it("requires an active parent for child creation and update", () => {
    expect(() => assertActiveParent(2, domains, "Lĩnh vực")).toThrow("không còn hoạt động");
    expect(() => assertActiveParent(1, domains, "Lĩnh vực")).not.toThrow();
    expect(() => assertActiveParent(999, domains, "Lĩnh vực")).toThrow("không tồn tại");
  });

  it("blocks deactivating a domain that has active specializations", () => {
    expect(() => assertCanDeactivate("domain", 1, specializations, technologies)).toThrow("Chuyên môn đang hoạt động");
    expect(() => assertCanDeactivate("domain", 2, specializations, technologies)).not.toThrow();
  });

  it("blocks deactivating a specialization that has active technologies", () => {
    expect(() => assertCanDeactivate("specialization", 11, specializations, technologies)).toThrow("Công nghệ đang hoạt động");
    expect(() => assertCanDeactivate("specialization", 12, specializations, technologies)).not.toThrow();
  });
});
