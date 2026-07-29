/**
 * Owner: feature/frm-dynamic-form.
 * AI scope: replace this empty runtime only when FRM has real dependencies.
 */
export type MockFrmRuntime = Readonly<Record<string, never>>;

const EMPTY_FRM_RUNTIME: MockFrmRuntime = Object.freeze({});

export const useMockFrmRuntime = (): MockFrmRuntime => EMPTY_FRM_RUNTIME;
