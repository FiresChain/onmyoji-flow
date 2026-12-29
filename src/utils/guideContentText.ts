import type { GraphNode } from "@/ts/schema";
import type { DojoProject } from "@/types/dojo";
import { projectTextGuide } from "./dojoTextProjection";
import { parseGuideDraft, type GuideDraft } from "./guideLab/draft";
import type { GuideProject } from "./guideLab/guideProject";
import { isRegularLongContent } from "./longContent";
import { cleanTeamText } from "./teamCodeProjection";

type TextSource = {
  key: string;
  label: string;
  value: string;
  update: (value: string) => DojoProject;
};

function validateDraft(draft: GuideDraft) {
  parseGuideDraft(draft, {
    projectRefs: true,
    expandedLineups: true,
    preserveMasterRows: true,
  });
  return draft;
}

function isDojoTitle(project: DojoProject, node: GraphNode) {
  const guide = project.guide;
  if (
    node.id === "dojo_long_page_heading" ||
    (guide && node.id === `guide_${guide.id}_cover_page_title`)
  )
    return true;

  const meta = node.properties.meta;
  const owner = meta?.dojoEntryId;
  if (project.dojoLayout === "long" || !meta?.dojoShared || !owner)
    return false;
  const matchup = guide?.keys.matchups.find(({ id }) => id === owner);
  if (node.id === `dojo_${owner}_page_heading`)
    return !!(
      matchup ||
      project.entries.some(
        ({ id, role }) => id === owner && role === "battle",
      ) ||
      guide?.keys.onmyoji.includes(owner) ||
      guide?.keys.unresolved.includes(owner)
    );
  return (
    !!matchup &&
    [...matchup.base, ...matchup.changes].some(
      (part) => node.id === `dojo_${owner}_${part}_page_heading`,
    )
  );
}

function textGuideField(
  project: DojoProject,
  guide: GuideProject,
  node: GraphNode,
): TextSource | undefined {
  const { draft, keys } = guide;
  const owner = node.properties.meta?.dojoEntryId;
  if (
    owner &&
    (node.id === `dojo_${owner}_skill_scene` ||
      node.id === `guide_${owner}_onmyoji_page_scene`)
  ) {
    const index = keys.onmyoji.indexOf(owner);
    const row = draft.onmyoji[index];
    if (!row) return;

    // Article skill rows may combine several explicit uses of the same caster.
    if (
      project.dojoLayout === "long" &&
      project.longEdition === "article" &&
      draft.onmyoji.length > 1 &&
      node.id.startsWith("dojo_")
    ) {
      const { skills } = projectTextGuide(guide, project.presentation);
      const caster = (i: number) => {
        const [member] = skills[i].members;
        return member.asset.assetId || member.name.normalize("NFKC");
      };
      if (
        draft.onmyoji.some(
          ({ when }, i) => i !== index && when && caster(i) === caster(index),
        )
      )
        return;
    }
    return {
      key: `onmyoji.${owner}.when`,
      label: "适用场景",
      value: row.when,
      update(value) {
        const when = cleanTeamText(value);
        if (when === row.when) return project;
        const onmyoji = draft.onmyoji.slice();
        onmyoji[index] = { ...row, when };
        return {
          ...project,
          guide: { ...guide, draft: validateDraft({ ...draft, onmyoji }) },
        };
      },
    };
  }

  if (owner && node.id === `dojo_${owner}_config_member_0_notes`) {
    const index = keys.builds.indexOf(owner);
    const row = draft.builds[index];
    if (!row) return;

    // A note duplicated in the requirements is omitted by the layout. Keep
    // that source entry and edit only the notes shown in the independent row.
    const requirements = new Set(row.requirements.map(({ value }) => value));
    const shown = row.notes.filter((note) => !requirements.has(note));
    if (shown.some((note) => note.includes("\n"))) return;
    const original = shown.join("\n");
    return {
      key: `build.${owner}.notes`,
      label: "配装备注",
      value: original,
      update(value) {
        const text = cleanTeamText(value);
        if (text === original) return project;
        const edited = text
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean);
        let next = 0;
        const notes = row.notes.flatMap((note) => {
          if (requirements.has(note)) return [note];
          return next < edited.length ? [edited[next++]] : [];
        });
        notes.push(...edited.slice(next));
        const builds = draft.builds.slice();
        builds[index] = { ...row, notes };
        return {
          ...project,
          guide: { ...guide, draft: validateDraft({ ...draft, builds }) },
        };
      },
    };
  }

  const legacyPrefix = `guide_${guide.id}_unresolved_page_item_`;
  const id = node.id.startsWith(legacyPrefix)
    ? node.id.slice(legacyPrefix.length)
    : owner && node.id === `dojo_${owner}_unresolved_text`
      ? owner
      : undefined;
  if (!id) return;
  const index = keys.unresolved.indexOf(id);
  if (index < 0) return;
  return {
    key: `unresolved.${id}`,
    label: "待核实",
    value: draft.unresolved[index],
    update(value) {
      const text = cleanTeamText(value);
      if (text === draft.unresolved[index]) return project;
      // Empty text cannot survive draft validation. Keep the row identity until
      // it is explicitly removed through a guide action.
      if (!text) throw new Error("待核实事项需要填写文字。");
      const unresolved = draft.unresolved.slice();
      unresolved[index] = text;
      return {
        ...project,
        guide: { ...guide, draft: validateDraft({ ...draft, unresolved }) },
      };
    },
  };
}

export function contentTextSource(
  project: DojoProject,
  node: GraphNode,
): TextSource | undefined {
  if (
    node.type !== "textNode" ||
    node.properties.meta?.independentContent === true
  )
    return;
  if (project.layout === "dojo") {
    const guide = project.guide;
    if (!isDojoTitle(project, node))
      return guide && textGuideField(project, guide, node);
    return {
      key: "title",
      label: "攻略标题",
      value:
        guide && node.id === `guide_${guide.id}_cover_page_title`
          ? guide.draft.title
          : project.title,
      update(value) {
        const title = cleanTeamText(value);
        if (title === project.title && (!guide || guide.draft.title === title))
          return project;
        return {
          ...project,
          title,
          ...(guide && {
            guide: {
              ...guide,
              draft: validateDraft({ ...guide.draft, title }),
            },
          }),
        };
      },
    };
  }

  const owner = node.properties.meta?.teamCardId;
  const encoded = owner && encodeURIComponent(owner);
  if (!isRegularLongContent(project)) {
    if (
      project.layout === "cover" &&
      owner &&
      project.entries.some(({ id }) => id === owner) &&
      node.id ===
        `regular_${encoded}:cover:node:textNode:${encodeURIComponent("封面副标题")}:0`
    ) {
      return {
        key: "note",
        label: "封面副标题",
        value: project.note,
        update: (value) => {
          const note = cleanTeamText(value);
          return note === project.note ? project : { ...project, note };
        },
      };
    }
    return;
  }

  if (
    project.layout === "cover" &&
    !project.entries.some(({ id }) => id === owner)
  )
    return;
  const prefix = `regular_dream_${project.layout === "cover" ? encoded : "shared"}_page_`;
  if (!node.id.startsWith(prefix)) return;
  const field = node.id.slice(prefix.length);
  switch (field) {
    case "title":
    case "subtitle": {
      const key = field === "title" ? "title" : "note";
      return {
        key,
        label: field === "title" ? "攻略标题" : "副标题",
        value: project[key],
        update: (value) => {
          const text = cleanTeamText(value);
          return text === project[key] ? project : { ...project, [key]: text };
        },
      };
    }
    case "author":
    case "bio": {
      const author = project.regular?.authorContent;
      const key = field === "author" ? "name" : "bio";
      const content = author ?? {
        name: project.byline ?? "",
        bio: "",
        avatar: "",
      };
      return {
        key: `author.${key}`,
        label: field === "author" ? "作者署名" : "作者简介",
        value: content[key],
        update(value) {
          const text = cleanTeamText(value);
          if (text === content[key]) return project;
          if (!author && field === "author")
            return { ...project, byline: text || undefined };
          return {
            ...project,
            regular: {
              ...project.regular,
              authorContent: { ...content, [key]: text },
            },
          };
        },
      };
    }
    case "preface":
    case "footerText": {
      const key = field === "preface" ? "prefaceText" : "footerText";
      return {
        key,
        label: field === "preface" ? "前言" : "页尾文字",
        value: project.regular?.[key] ?? "",
        update: (value) => {
          const text = cleanTeamText(value);
          return text === (project.regular?.[key] ?? "")
            ? project
            : {
                ...project,
                regular: { ...project.regular, [key]: text || undefined },
              };
        },
      };
    }
  }
}
