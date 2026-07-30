const UNSAFE_CONTENT_PATTERNS: readonly RegExp[] = [
  /<\s*script\b/i,
  /<\s*(?:iframe|object|embed|style|link)\b/i,
  /\bon[a-z]+\s*=/i,
  /\bjavascript\s*:/i,
];

export const getUnsafeContentFindings = (
  value: string,
): readonly string[] => {
  const findings: string[] = [];
  UNSAFE_CONTENT_PATTERNS.forEach((pattern) => {
    if (pattern.test(value)) findings.push("Không cho phép nội dung HTML hoặc mã lệnh không an toàn.");
  });
  return findings.length ? [findings[0]] : [];
};

export const assertSafePlainText = (value: string): void => {
  const finding = getUnsafeContentFindings(value)[0];
  if (finding) throw new Error(finding);
};
