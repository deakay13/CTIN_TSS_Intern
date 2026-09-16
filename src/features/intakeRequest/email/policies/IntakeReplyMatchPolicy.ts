/**
 * Intake-level reply match policy.
 *
 * Closes a gap that IntakeEmailClassificationPolicy does not cover: that
 * policy's `ExistingTicketReply` outcome only matches replies against an
 * already-converted Ticket (via IIntakeExistingThreadResolver). It has no
 * outcome for "this is a reply to an Intake that has not been converted to
 * a Ticket yet" — so today such a reply falls through to `NewCase` and
 * spawns a duplicate TSS_IntakeRequests row. This module supplies that
 * missing decision, meant to run BEFORE classifyEmail:
 *
 *   1. matchIntakeReply(...) against TSS_IntakeMessages
 *      - match found  -> append a new TSS_IntakeMessages row under that
 *        Intake; classifyEmail is not called at all for this email.
 *      - no match     -> fall through to classifyEmail exactly as today.
 *
 * Pure, deterministic, no I/O — same shape as classifyEmail: the caller is
 * responsible for fetching `candidateMessages` (a SharePoint query filtered
 * to messages whose InternetMessageId equals the envelope's InReplyTo or
 * appears in its References, restricted to un-converted Intakes) and passing
 * them in.
 *
 * Invariant (same as IntakeEmailClassificationPolicy): never use subject
 * text or sender/time proximity as matching evidence. Only InReplyTo/
 * References header identity counts. If the candidates resolve to more than
 * one distinct Intake, fail closed (no match) rather than guessing.
 */

import type { IIntakeEmailEnvelope, IIntakeReplyMatch } from "../contracts/IntakeEmailContracts";

export interface IIntakeReplyMatchCandidate {
  readonly intakeId: number;
  readonly internetMessageId: string;
}

export interface IIntakeReplyMatchInput {
  readonly envelope: IIntakeEmailEnvelope;
  /**
   * Candidate TSS_IntakeMessages rows whose InternetMessageId is a
   * plausible parent of this envelope (already restricted by the caller to
   * un-converted Intakes — a converted Intake's replies belong to
   * IIntakeExistingThreadResolver, not this policy).
   */
  readonly candidateMessages: readonly IIntakeReplyMatchCandidate[];
}

export function matchIntakeReply(input: IIntakeReplyMatchInput): IIntakeReplyMatch | undefined {
  const { envelope, candidateMessages } = input;
  if (candidateMessages.length === 0) return undefined;

  const inReplyTo = envelope.inReplyTo?.trim();
  if (inReplyTo) {
    const direct = findUnambiguousMatch(candidateMessages, inReplyTo);
    if (direct === "ambiguous") return undefined;
    if (direct) {
      return {
        intakeId: direct.intakeId,
        matchedBy: "InReplyTo",
        matchedMessageInternetId: direct.internetMessageId,
      };
    }
  }

  for (const reference of envelope.references) {
    const ref = reference.trim();
    if (!ref) continue;
    const viaReference = findUnambiguousMatch(candidateMessages, ref);
    if (viaReference === "ambiguous") return undefined;
    if (viaReference) {
      return {
        intakeId: viaReference.intakeId,
        matchedBy: "References",
        matchedMessageInternetId: viaReference.internetMessageId,
      };
    }
  }

  return undefined;
}

/**
 * Returns the matching candidate, "ambiguous" if matches span more than one
 * distinct Intake, or undefined when nothing matches this identity.
 */
function findUnambiguousMatch(
  candidates: readonly IIntakeReplyMatchCandidate[],
  internetMessageId: string,
): IIntakeReplyMatchCandidate | "ambiguous" | undefined {
  const matches = candidates.filter((c) => c.internetMessageId.trim() === internetMessageId);
  if (matches.length === 0) return undefined;

  const distinctIntakeIds = new Set(matches.map((m) => m.intakeId));
  if (distinctIntakeIds.size > 1) return "ambiguous";

  return matches[0];
}
