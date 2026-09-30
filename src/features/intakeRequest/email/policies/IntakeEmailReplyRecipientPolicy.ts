export const isValidIntakeEmailAddress = (address: string): boolean =>
  /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(address);

export const splitIntakeEmailRecipients = (value: string): string[] => value
  .split(/[,;]/)
  .map((address) => address.trim().toLowerCase())
  .filter(Boolean);

/** Carry forward the received To/CC while keeping each outgoing recipient unique. */
export const resolveIntakeEmailReplyRecipients = (
  to: string,
  sourceTo: readonly string[] = [],
  sourceCc: readonly string[] = [],
  additionalCc: readonly string[] = [],
  systemCc: readonly string[] = [],
): { readonly to: readonly string[]; readonly cc: readonly string[] } => {
  const toRecipients = Array.from(new Set(splitIntakeEmailRecipients(to)));
  const seen = new Set(toRecipients);
  const cc: string[] = [];
  for (const value of [
    ...sourceTo,
    ...sourceCc,
    ...systemCc,
    ...additionalCc,
  ]) {
    for (const email of splitIntakeEmailRecipients(value)) {
      if (!seen.has(email)) {
        seen.add(email);
        cc.push(email);
      }
    }
  }
  return { to: toRecipients, cc };
};
