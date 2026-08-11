import type { TemplateStatus } from "../../models/formTemplate";

/**
 * Assigns a business release number to chronological SharePoint snapshots.
 * Only a transition into Published creates a release; consecutive Published
 * audit revisions remain part of the same business release.
 */
export const derivePublicationVersions = (
  chronologicalStatuses: readonly TemplateStatus[],
): readonly number[] => {
  let publishedVersion = 0;
  let previousStatus: TemplateStatus | undefined;
  return chronologicalStatuses.map((status) => {
    if (status === "Published" && previousStatus !== "Published") {
      publishedVersion += 1;
    }
    previousStatus = status;
    return publishedVersion;
  });
};
