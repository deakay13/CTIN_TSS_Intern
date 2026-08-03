import { runInThisContext } from "vm";

const NodeAbortController = runInThisContext(
  "AbortController",
) as typeof AbortController;

export const runReportRepositoryContract = (
  name: string,
  probe: (signal: AbortSignal) => Promise<unknown>,
): void => {
  describe(name, () => {
    it("propagates an already-aborted AbortSignal", async () => {
      const controller = new NodeAbortController();
      controller.abort();

      await expect(probe(controller.signal)).rejects.toMatchObject({
        name: "AbortError",
      });
    });
  });
};
