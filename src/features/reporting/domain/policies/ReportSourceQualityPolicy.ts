import {
  REPORT_SOURCE_VALIDATION_REASONS,
  type IReportDataQuality,
  type IReportQuarantineEvidence,
  type IReportQuarantineViolation,
  type IReportSourceValidationDiagnostic,
  type ReportDataQualitySeverity,
  type ReportSourceValidationReason,
} from "../models/ReportDataQuality";

const isReason = (value: string): value is ReportSourceValidationReason =>
  (REPORT_SOURCE_VALIDATION_REASONS as readonly string[]).indexOf(value) >= 0;

const QUARANTINE_SAMPLE_LIMIT = 20;
const VALUE_SHAPES = [
  "empty",
  "plainText",
  "jsonString",
  "statusEnvelope",
  "transitionJournal",
  "jsonObject",
  "invalidJson",
  "invalidType",
] as const;
const STATUS_SOURCES = ["status", "targetStatus", "changes.status"] as const;

export class ReportSourceQualityPolicy {
  private readonly candidateTicketIds?: Set<number>;
  private readonly excludedTicketIds = new Set<number>();
  private readonly observedFailures = new Set<string>();
  private readonly reasonCounts: Partial<Record<ReportSourceValidationReason, number>> = {};
  private readonly listCounts: Record<string, number> = {};
  private readonly violationSamples: IReportQuarantineViolation[] = [];

  private constructor(private readonly fixedCandidateTicketCount: number, candidateTicketIds?: Set<number>) {
    this.candidateTicketIds = candidateTicketIds;
  }

  public static fromCandidateIds(ticketIds: readonly number[]): ReportSourceQualityPolicy {
    if (!Array.isArray(ticketIds)) throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
    const uniqueIds = new Set<number>();
    ticketIds.forEach((ticketId) => {
      this.assertTicketId(ticketId, "REPORT_SOURCE_QUALITY_INPUT_INVALID");
      uniqueIds.add(ticketId);
    });
    return new ReportSourceQualityPolicy(0, uniqueIds);
  }

  public static fromCandidateCount(candidateTicketCount: number): ReportSourceQualityPolicy {
    if (!Number.isInteger(candidateTicketCount) || candidateTicketCount < 0) {
      throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
    }
    return new ReportSourceQualityPolicy(candidateTicketCount);
  }

  public observeCandidate(ticketId: number): void {
    ReportSourceQualityPolicy.assertTicketId(ticketId, "REPORT_SOURCE_RELATION_UNATTRIBUTED");
    if (!this.candidateTicketIds) throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
    this.candidateTicketIds.add(ticketId);
  }

  public candidateIds(): readonly number[] {
    if (!this.candidateTicketIds) throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
    return Array.from(this.candidateTicketIds).sort((left, right) => left - right);
  }

  public quarantine(
    ticketId: number,
    reason: ReportSourceValidationReason,
    listCode: string,
    occurrenceKey?: string,
    violationSample?: IReportQuarantineViolation,
  ): void {
    ReportSourceQualityPolicy.assertTicketId(ticketId, "REPORT_SOURCE_RELATION_UNATTRIBUTED");
    if (!isReason(reason) || typeof listCode !== "string" || listCode.trim().length === 0) {
      throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
    }
    this.excludedTicketIds.add(ticketId);
    if (occurrenceKey !== undefined) {
      if (typeof occurrenceKey !== "string" || occurrenceKey.trim().length === 0) {
        throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
      }
      if (this.observedFailures.has(occurrenceKey)) return;
      this.observedFailures.add(occurrenceKey);
    }
    this.reasonCounts[reason] = (this.reasonCounts[reason] ?? 0) + 1;
    this.listCounts[listCode] = (this.listCounts[listCode] ?? 0) + 1;
    if (violationSample) this.addViolationSample(violationSample, ticketId, reason, listCode);
  }

  public merge(evidence: IReportQuarantineEvidence): void {
    if (!evidence || !Array.isArray(evidence.ticketIds) ||
      !evidence.reasonCounts || typeof evidence.reasonCounts !== "object" ||
      !evidence.listCounts || typeof evidence.listCounts !== "object") {
      throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
    }
    if (evidence.violationSamples !== undefined && !Array.isArray(evidence.violationSamples)) {
      throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
    }
    const evidenceTicketIds = new Set<number>();
    evidence.ticketIds.forEach((ticketId) => {
      ReportSourceQualityPolicy.assertTicketId(ticketId, "REPORT_SOURCE_RELATION_UNATTRIBUTED");
      evidenceTicketIds.add(ticketId);
      this.excludedTicketIds.add(ticketId);
    });
    Object.keys(evidence.reasonCounts).forEach((key) => {
      if (!isReason(key)) throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
      const value = evidence.reasonCounts[key];
      if (!Number.isInteger(value) || (value as number) < 0) {
        throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
      }
      this.reasonCounts[key] = (this.reasonCounts[key] ?? 0) + (value as number);
    });
    Object.keys(evidence.listCounts).forEach((listCode) => {
      const value = evidence.listCounts[listCode];
      if (listCode.trim().length === 0 || !Number.isInteger(value) || value < 0) {
        throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
      }
      this.listCounts[listCode] = (this.listCounts[listCode] ?? 0) + value;
    });
    evidence.violationSamples?.forEach((sample) => {
      if (!evidenceTicketIds.has(sample.ticketId)) {
        throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
      }
      this.addViolationSample(sample, sample.ticketId, sample.reason, sample.listCode);
    });
  }

  public isQuarantined(ticketId: number): boolean {
    return this.excludedTicketIds.has(ticketId);
  }

  public assertWithinThreshold(): void {
    // Graceful degradation: does not throw to allow rendering valid records
  }

  public snapshot(): IReportDataQuality {
    const excludedTicketCount = this.excludedTicketIds.size;
    const candidateTicketCount = this.getCandidateTicketCount();
    const validTicketCount = Math.max(0, candidateTicketCount - excludedTicketCount);
    const excludedRatioPercent = candidateTicketCount > 0
      ? Math.round((excludedTicketCount / candidateTicketCount) * 1000) / 10
      : 0;
    const severity: ReportDataQualitySeverity = excludedTicketCount === 0
      ? "none"
      : (excludedRatioPercent >= 5 || excludedTicketCount > 50 ? "significant" : "moderate");

    return {
      status: excludedTicketCount > 0 ? "partial" : "complete",
      candidateTicketCount,
      excludedTicketCount,
      validTicketCount,
      excludedRatioPercent,
      severity,
      reasonCounts: { ...this.reasonCounts },
    };
  }

  public evidence(): IReportQuarantineEvidence {
    const evidence: IReportQuarantineEvidence = {
      ticketIds: this.sampleTicketIds(Number.MAX_SAFE_INTEGER),
      reasonCounts: { ...this.reasonCounts },
      listCounts: { ...this.listCounts },
    };
    if (this.violationSamples.length > 0) {
      return {
        ...evidence,
        violationSamples: this.violationSamples.map((sample) => ({
          ...sample,
          diagnostic: sample.diagnostic ? { ...sample.diagnostic } : undefined,
        })),
      };
    }
    return evidence;
  }

  public sampleTicketIds(limit = 20): readonly number[] {
    if (!Number.isInteger(limit) || limit < 0) {
      throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
    }
    return Array.from(this.excludedTicketIds)
      .sort((left, right) => left - right)
      .slice(0, limit);
  }

  private static assertTicketId(ticketId: number, code: string): void {
    if (!Number.isInteger(ticketId) || ticketId <= 0) throw new Error(code);
  }

  private addViolationSample(
    sample: IReportQuarantineViolation,
    ticketId: number,
    reason: ReportSourceValidationReason,
    listCode: string,
  ): void {
    this.assertViolationSample(sample, ticketId, reason, listCode);
    const alreadyRecorded = this.violationSamples.some((recorded) =>
      ReportSourceQualityPolicy.sameViolationSample(recorded, sample));
    if (alreadyRecorded) return;

    this.violationSamples.push({
      ...sample,
      diagnostic: sample.diagnostic ? { ...sample.diagnostic } : undefined,
    });
    this.violationSamples.sort(ReportSourceQualityPolicy.compareViolationSamples);
    this.violationSamples.splice(QUARANTINE_SAMPLE_LIMIT);
  }

  private assertViolationSample(
    sample: IReportQuarantineViolation,
    ticketId: number,
    reason: ReportSourceValidationReason,
    listCode: string,
  ): void {
    if (!sample || sample.ticketId !== ticketId || sample.reason !== reason ||
      sample.listCode !== listCode || typeof sample.fieldCode !== "string" ||
      sample.fieldCode.trim().length === 0) {
      throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
    }
    if (sample.itemId !== undefined) {
      ReportSourceQualityPolicy.assertTicketId(sample.itemId, "REPORT_SOURCE_QUALITY_INPUT_INVALID");
    }
    if (sample.diagnostic !== undefined) {
      this.assertDiagnostic(sample.diagnostic);
    }
  }

  private assertDiagnostic(diagnostic: IReportSourceValidationDiagnostic): void {
    if ((VALUE_SHAPES as readonly string[]).indexOf(diagnostic.valueShape) < 0) {
      throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
    }
    if (diagnostic.statusSource !== undefined &&
      (STATUS_SOURCES as readonly string[]).indexOf(diagnostic.statusSource) < 0) {
      throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
    }
    if (diagnostic.statusCandidate !== undefined &&
      (typeof diagnostic.statusCandidate !== "string" ||
        diagnostic.statusCandidate.trim().length === 0 || diagnostic.statusCandidate.length > 64)) {
      throw new Error("REPORT_SOURCE_QUALITY_INPUT_INVALID");
    }
  }

  private static compareViolationSamples(
    left: IReportQuarantineViolation,
    right: IReportQuarantineViolation,
  ): number {
    if (left.ticketId !== right.ticketId) return left.ticketId - right.ticketId;
    if (left.listCode !== right.listCode) return left.listCode.localeCompare(right.listCode);
    if ((left.itemId ?? 0) !== (right.itemId ?? 0)) return (left.itemId ?? 0) - (right.itemId ?? 0);
    return left.fieldCode.localeCompare(right.fieldCode);
  }

  private static sameViolationSample(
    left: IReportQuarantineViolation,
    right: IReportQuarantineViolation,
  ): boolean {
    return left.ticketId === right.ticketId &&
      left.listCode === right.listCode &&
      left.itemId === right.itemId &&
      left.fieldCode === right.fieldCode &&
      left.reason === right.reason &&
      left.diagnostic?.valueShape === right.diagnostic?.valueShape &&
      left.diagnostic?.statusSource === right.diagnostic?.statusSource &&
      left.diagnostic?.statusCandidate === right.diagnostic?.statusCandidate;
  }

  private getCandidateTicketCount(): number {
    return this.candidateTicketIds?.size ?? this.fixedCandidateTicketCount;
  }
}

export default ReportSourceQualityPolicy;
