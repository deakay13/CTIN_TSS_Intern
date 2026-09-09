import { readIntakeEmailCc } from
  "@features/intakeRequest/helpers/intakeEmailCcMapper";

describe("readIntakeEmailCc", () => {
  it("reads the canonical array of recipient objects", () => {
    expect(readIntakeEmailCc(JSON.stringify([
      { email: "support@example.com", name: "Support" },
      { email: "observer@example.com" },
    ]))).toEqual(["support@example.com", "observer@example.com"]);
  });

  it("returns undefined when CC was not captured or is malformed", () => {
    expect(readIntakeEmailCc(undefined)).toBeUndefined();
    expect(readIntakeEmailCc("not-json")).toBeUndefined();
    expect(readIntakeEmailCc(JSON.stringify([{ name: "Missing address" }]))).toBeUndefined();
  });
});
