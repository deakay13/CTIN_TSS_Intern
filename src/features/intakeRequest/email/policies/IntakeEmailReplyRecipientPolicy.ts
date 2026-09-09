import { INTAKE_SYSTEM_CC_EMAIL } from "../../constants";

export const isValidIntakeEmailAddress = (address: string): boolean =>
  /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(address);

export const splitIntakeEmailRecipients = (value: string): string[] => value
  .split(/[,;]/)
  .map((address) => address.trim().toLowerCase())
  .filter(Boolean);

/** Carry forward the received CC and retain the system mailbox even when it is the sender. */
export const resolveIntakeEmailReplyRecipients = (
  to: string,
  sourceCc: readonly string[] = [],
  additionalCc: readonly string[] = [],
): { readonly to: readonly string[]; readonly cc: readonly string[] } => {
  const toRecipients = Array.from(new Set(splitIntakeEmailRecipients(to)));
  const seen = new Set(toRecipients);
  const cc: string[] = [];
  for (const value of [...sourceCc, INTAKE_SYSTEM_CC_EMAIL, ...additionalCc]) {
    const email = value.trim().toLowerCase();
    if (!seen.has(email)) {
      seen.add(email);
      cc.push(email);
    }
  }
  return { to: toRecipients, cc };
};
