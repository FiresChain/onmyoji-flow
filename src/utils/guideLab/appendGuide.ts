import type { DojoProject } from "@/types/dojo";
import { parseGuideDraft, type GuideDraft } from "./draft";
import { createGuideProject } from "./guideProject";

/** Append an independent draft without binding its candidates to existing copies. */
export function appendGuideDraft(
  project: DojoProject,
  input: GuideDraft,
): DojoProject {
  if (project.layout !== "dojo") throw new Error("请选择 PVP 画布。");
  const draft = parseGuideDraft(input);
  const previous = project.guide;
  const title = project.title || previous?.draft.title || draft.title;
  if (previous) {
    const used = new Set([
      ...previous.keys.builds,
      ...previous.draft.builds.map((build) => build.buildId),
    ]);
    const renamed = new Map<string, string>();
    for (const build of draft.builds) {
      if (!build.buildId || !used.has(build.buildId)) continue;
      const id = crypto.randomUUID();
      renamed.set(build.buildId, id);
      build.buildId = id;
    }
    for (const match of draft.matchups) {
      for (const row of [...match.base, ...match.changes]) {
        for (const refs of Object.values(row.buildRefs ?? {})) {
          refs.forEach((id, i) => {
            if (id && renamed.has(id)) refs[i] = renamed.get(id)!;
          });
        }
      }
    }
    const old = previous.draft;
    draft.matchups.unshift(...old.matchups);
    draft.builds.unshift(...old.builds);
    draft.onmyoji.unshift(...old.onmyoji);
    draft.unresolved.unshift(...old.unresolved);
  }
  const guide = createGuideProject(
    { ...draft, title: previous?.draft.title || draft.title },
    project.theme,
    previous,
  );
  return { ...project, title, guide };
}
