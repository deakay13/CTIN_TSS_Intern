const REP4A_REQUIRED_ADAPTERS = [
  "summary",
  "filterOptions",
  "detail",
  "savedView",
  "export",
] as const;

type ReportAdapterName = typeof REP4A_REQUIRED_ADAPTERS[number];
type Rep4Phase = "REP-4A" | "REP-4B" | "REP-4C" | "REP-4D";

export interface IRep4ReadinessEvidence {
  readonly registeredAdapters: readonly ReportAdapterName[];
  readonly queryPerformanceEvidenceReady: boolean;
  readonly securityConsistencyEvidenceReady: boolean;
  readonly uniqueProductionBindingVerified: boolean;
}

export interface IRep4GateStatus {
  readonly phase: Rep4Phase;
  readonly status: "ready" | "blocked";
  readonly missing: readonly string[];
}

const gateStatus = (
  phase: Rep4Phase,
  missing: readonly string[],
): IRep4GateStatus => ({
  phase,
  status: missing.length === 0 ? "ready" : "blocked",
  missing,
});

export const evaluateRep4Readiness = (
  evidence: IRep4ReadinessEvidence,
): readonly IRep4GateStatus[] => {
  const registered = new Set(evidence.registeredAdapters);
  const rep4AMissing = REP4A_REQUIRED_ADAPTERS.filter((adapter) => !registered.has(adapter));
  const rep4BMissing = evidence.queryPerformanceEvidenceReady
    ? []
    : ["queryPerformanceEvidence"];
  const rep4CMissing = evidence.securityConsistencyEvidenceReady
    ? []
    : ["securityConsistencyEvidence"];
  const rep4DDependencies = [
    ...(rep4AMissing.length === 0 ? [] : ["REP-4A"]),
    ...(rep4BMissing.length === 0 ? [] : ["REP-4B"]),
    ...(rep4CMissing.length === 0 ? [] : ["REP-4C"]),
    ...(evidence.uniqueProductionBindingVerified ? [] : ["uniqueProductionBinding"]),
  ];

  return [
    gateStatus("REP-4A", rep4AMissing),
    gateStatus("REP-4B", rep4BMissing),
    gateStatus("REP-4C", rep4CMissing),
    gateStatus("REP-4D", rep4DDependencies),
  ];
};
