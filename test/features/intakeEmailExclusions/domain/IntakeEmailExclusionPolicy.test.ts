import {
  assertUniqueIntakeEmailExclusion,
  getIntakeEmailExclusionRedundancyWarning,
  matchIntakeEmailExclusion,
  normalizeIntakeEmailExclusionDraft,
} from "@features/intakeEmailExclusions/domain/policies/IntakeEmailExclusionPolicy";
import type {
  IIntakeEmailExclusionRule,
  IntakeEmailExclusionMatchType,
} from "@features/intakeEmailExclusions/domain/models/IntakeEmailExclusion";

const rule = (
  id: number,
  matchType: IntakeEmailExclusionMatchType,
  value: string,
  isActive = true,
): IIntakeEmailExclusionRule => ({
  id,
  matchType,
  value,
  isActive,
  normalizedKey: `${matchType}:${value}`,
});

describe("IntakeEmailExclusionPolicy", () => {
  it("normalizes exact email, note, and normalized key", () => {
    expect(
      normalizeIntakeEmailExclusionDraft({
        matchType: "Email",
        value: " User@Example.COM ",
        note: "  vận hành  ",
        isActive: true,
      }),
    ).toEqual({
      matchType: "Email",
      value: "user@example.com",
      note: "vận hành",
      isActive: true,
      normalizedKey: "Email:user@example.com",
    });
  });

  it("normalizes a domain with a leading @ and surrounding dots", () => {
    expect(
      normalizeIntakeEmailExclusionDraft({
        matchType: "Domain",
        value: " @Alerts.Example.COM. ",
        isActive: true,
      }).value,
    ).toBe("alerts.example.com");
  });

  it.each(["https://example.com", "example.com/path", "*.example.com", "user@example.com"])(
    "rejects invalid domain input %s",
    (value) => {
      expect(() =>
        normalizeIntakeEmailExclusionDraft({
          matchType: "Domain",
          value,
          isActive: true,
        }),
      ).toThrow("Tên miền không hợp lệ");
    },
  );

  it("matches root/subdomain with a label boundary", () => {
    const rules = [rule(1, "Domain", "miawifi.vn")];
    expect(matchIntakeEmailExclusion("a@miawifi.vn", rules, 7)?.ruleId).toBe(1);
    expect(matchIntakeEmailExclusion("a@alerts.miawifi.vn", rules, 8)?.ruleId).toBe(1);
    expect(matchIntakeEmailExclusion("a@notmiawifi.vn", rules, 9)).toBeUndefined();
  });

  it("ignores inactive rules and invalid senders", () => {
    expect(matchIntakeEmailExclusion("not-an-email", [rule(1, "Domain", "example.com")])).toBeUndefined();
    expect(matchIntakeEmailExclusion("a@example.com", [rule(1, "Domain", "example.com", false)])).toBeUndefined();
  });

  it("prefers exact email, then the longest domain", () => {
    const rules = [
      rule(1, "Domain", "example.com"),
      rule(2, "Domain", "alerts.example.com"),
      rule(3, "Email", "ops@alerts.example.com"),
    ];
    expect(matchIntakeEmailExclusion("ops@alerts.example.com", rules)?.ruleId).toBe(3);
    expect(matchIntakeEmailExclusion("other@alerts.example.com", rules)?.ruleId).toBe(2);
  });

  it("blocks duplicate normalized keys regardless of active state", () => {
    const normalized = normalizeIntakeEmailExclusionDraft({
      matchType: "Email",
      value: "OPS@example.com",
      isActive: true,
    });
    expect(() =>
      assertUniqueIntakeEmailExclusion(normalized, [rule(4, "Email", "ops@example.com", false)]),
    ).toThrow("Quy tắc đã tồn tại");
    expect(() =>
      assertUniqueIntakeEmailExclusion(normalized, [rule(4, "Email", "ops@example.com")], 4),
    ).not.toThrow();
  });

  it("warns without blocking when a domain covers an exact email", () => {
    expect(
      getIntakeEmailExclusionRedundancyWarning(
        { matchType: "Email", value: "ops@alerts.example.com", isActive: true },
        [rule(1, "Domain", "example.com")],
      ),
    ).toContain("đã được bao phủ");
  });
});
