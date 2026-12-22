import type { GraphDocument, GraphNode } from "@/ts/schema";
import type { DojoProject } from "@/types/dojo";
import type {
  ContentLibrary,
  LongContent,
  PendingLongContent,
} from "@/types/longContent";
import { linkedTeamTheme } from "./linkedTeamArt";
import { bodyWidth, textHeight } from "./linkedTeamLayout";
import { authorAvatarId, coverImageId } from "./longSectionCanvas";

const nameId = "dojo_long_page_authorName";
const bioId = "dojo_long_page_authorBio";

type ContentText = GraphNode["properties"]["text"];
type AuthorNameNode = { id: string; properties?: { text?: ContentText } };

// Store words and line breaks only. An author's previous theme and inline
// formatting must not override the target theme or introduce arbitrary HTML.
function words(text?: ContentText) {
  if (!text || typeof text.content !== "string") return "";
  if (text.rich === false) return text.content;
  const template = document.createElement("template");
  template.innerHTML = text.content;
  for (const br of template.content.querySelectorAll("br"))
    br.replaceWith("\n");
  for (const block of template.content.querySelectorAll("p,li,div,h1,h2,h3"))
    block.append("\n");
  return (template.content.textContent ?? "").replaceAll("\u00a0", " ").trim();
}

export function watermarkAuthorName(
  nodes: readonly AuthorNameNode[],
  fallback: string,
): string {
  const name = words(
    nodes.find((node) => node.id === nameId)?.properties?.text,
  );
  return resolveAuthorName(name, fallback);
}

export function resolveAuthorName(name: string, fallback: string) {
  for (const candidate of [name, fallback]) {
    const text = candidate.replace(/\s+/g, " ").trim();
    if (text && text !== "作者名字") return text;
  }
  return "";
}

export function currentLongContent(project: DojoProject, graph: GraphDocument) {
  const node = (id: string) => graph.nodes.find((n) => n.id === id);
  const cover = node(coverImageId);
  const pending = project.pendingLongContent;
  const url = cover?.properties.image?.url ?? pending?.cover;
  const followTheme =
    !pending?.cover &&
    !cover?.properties.meta?.fixedCover &&
    (!url || url === linkedTeamTheme(project.theme).art);
  const flags = project.longDetails;
  const author = pending?.author;
  const avatar =
    node(authorAvatarId)?.properties.image?.url ?? author?.avatar ?? "";
  const name = author?.name ?? words(node(nameId)?.properties.text);
  const bio = author?.bio ?? words(node(bioId)?.properties.text);
  const showAvatar = flags?.authorAvatar !== false && !!avatar;
  const showName = flags?.authorName !== false && !!name.trim();
  const showBio = flags?.authorBio !== false && !!bio.trim();
  return {
    followTheme,
    cover: url ? { kind: "cover" as const, url } : undefined,
    author:
      showAvatar || showName || showBio
        ? {
            kind: "author" as const,
            avatar,
            name,
            bio,
            showAvatar,
            showName,
            showBio,
          }
        : undefined,
  };
}

// The empty cover URL is a one-shot request to restore the current theme.
export function selectLongContent(
  project: DojoProject,
  item: LongContent,
): DojoProject {
  const pending = { ...project.pendingLongContent };
  const sections = { ...project.longSections, [item.kind]: true };
  if (item.kind === "cover") {
    pending.cover = item.url;
    return { ...project, longSections: sections, pendingLongContent: pending };
  }
  const { name, bio, avatar, showName, showBio, showAvatar } = item;
  pending.author = { name, bio, avatar };
  const width = bodyWidth - (showAvatar ? 130 : 0);
  return {
    ...project,
    longSections: sections,
    pendingLongContent: pending,
    longDetails: {
      ...project.longDetails,
      authorAvatar: showAvatar,
      authorName: showName,
      authorBio: showBio,
    },
    longTextHeights: {
      ...project.longTextHeights,
      authorName: Math.max(60, textHeight(name, width, 32)),
      authorBio: Math.max(50, textHeight(bio, width, 24)),
    },
  };
}

export function withContentDefaults(
  project: DojoProject,
  library: ContentLibrary,
) {
  let next = project;
  for (const item of library.items) {
    if (item.id === library.defaults[item.kind])
      next = selectLongContent(next, item);
  }
  return next;
}

// Patch only the chosen content after the three-way merge. All other edits,
// including styles and independent layout offsets, belong to this canvas.
export function placeLongContent(
  graph: GraphDocument,
  pending: PendingLongContent,
  theme: string,
) {
  const node = (id: string) => graph.nodes.find((n) => n.id === id);
  if (pending.cover !== undefined) {
    const cover = node(coverImageId);
    if (cover?.properties.image) {
      const meta = { ...cover.properties.meta };
      if (pending.cover) meta.fixedCover = true;
      else delete meta.fixedCover;
      cover.properties.meta = meta;
      cover.properties.image = {
        ...cover.properties.image,
        url: pending.cover || linkedTeamTheme(theme).art,
      };
    }
  }
  if (pending.author) {
    const { avatar, name, bio } = pending.author;
    const image = node(authorAvatarId);
    if (image?.properties.image && avatar)
      image.properties.image = { ...image.properties.image, url: avatar };
    for (const [id, content] of [
      [nameId, name],
      [bioId, bio],
    ]) {
      const target = node(id);
      if (target) target.properties.text = { content, rich: false };
    }
  }
}
