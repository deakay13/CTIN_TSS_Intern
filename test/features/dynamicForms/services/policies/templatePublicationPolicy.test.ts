import { derivePublicationVersions } from
  "@features/dynamicForms/services/policies/templatePublicationPolicy";

describe("templatePublicationPolicy", () => {
  it("increments only when lifecycle transitions into Published", () => {
    expect(derivePublicationVersions([
      "Draft",
      "Draft",
      "Published",
      "Published",
      "Draft",
      "Published",
      "Archived",
    ])).toEqual([0, 0, 1, 1, 1, 2, 2]);
  });
});
