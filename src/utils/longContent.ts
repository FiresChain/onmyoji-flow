import { themeLayout } from "@/configs/themePack";
import { dreamFlightId } from "@/configs/originals";
import dreamFlightWide from "@/configs/originals/art/dream-flight-wide.webp?inline";
import type { GraphDocument, GraphNode } from "@/ts/schema";
import type { DojoProject } from "@/types/dojo";
import type {
  ContentKind,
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
type RegularContentField = "cover" | "author" | "bio" | "avatar";

function regularContentField(id: string, field: RegularContentField) {
  return id.startsWith("regular_dream_") && id.endsWith(`_page_${field}`);
}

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
  const author =
    nodes.find((node) => node.id === nameId) ??
    nodes.find((node) => regularContentField(node.id, "author"));
  return resolveAuthorName(words(author?.properties?.text), fallback);
}

export function resolveAuthorName(name: string, fallback: string) {
  for (const candidate of [name, fallback]) {
    const text = candidate.replace(/\s+/g, " ").trim();
    if (text && text !== "作者名字") return text;
  }
  return "";
}

export function isRegularLongContent(project: DojoProject) {
  return (
    project.layout !== "dojo" &&
    (project.theme === dreamFlightId ||
      themeLayout(project.theme) === "regular-guide") &&
    (project.layout === "cover" || !project.customTemplate)
  );
}

export function supportsLongContent(project: DojoProject) {
  return project.layout === "dojo"
    ? project.dojoLayout === "long"
    : isRegularLongContent(project);
}

function currentRegularContent(project: DojoProject, graph: GraphDocument) {
  const node = (field: RegularContentField) =>
    graph.nodes.find((n) => regularContentField(n.id, field));
  const read = (field: "author" | "bio", stored: string) => {
    const text = node(field)?.properties.text;
    const live = text && words(text);
    return live === undefined || live === stored.replace(/\s+/g, " ").trim()
      ? stored
      : live;
  };
  const settings = project.regular;
  const author = settings?.authorContent;
  const name = read("author", author?.name ?? project.byline ?? "");
  const bio = read("bio", author?.bio ?? "");
  const avatar = node("avatar")?.properties.image?.url ?? author?.avatar ?? "";
  const url = node("cover")?.properties.image?.url ?? settings?.coverUrl;
  const themeCover =
    project.layout === "cover" && project.theme === dreamFlightId
      ? dreamFlightWide
      : linkedTeamTheme(project.theme).art;
  return {
    regular: true,
    followTheme: !settings?.coverUrl && (!url || url === themeCover),
    cover: url ? { kind: "cover" as const, url } : undefined,
    author:
      name || bio || avatar
        ? {
            kind: "author" as const,
            name,
            bio,
            avatar,
            showName: settings?.authorName !== false && !!name.trim(),
            showBio: settings?.authorBio !== false && !!bio.trim(),
            showAvatar: settings?.authorAvatar !== false && !!avatar,
          }
        : undefined,
  };
}

export function currentLongContent(project: DojoProject, graph: GraphDocument) {
  if (isRegularLongContent(project))
    return currentRegularContent(project, graph);
  const node = (id: string) => graph.nodes.find((n) => n.id === id);
  const cover = node(coverImageId);
  const pending = project.pendingLongContent;
  const url = cover?.properties.image?.url ?? pending?.cover;
  const followTheme = !pending?.cover && !cover?.properties.meta?.fixedCover;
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
    regular: false,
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

function selectRegularContent(project: DojoProject, item: LongContent) {
  const regular = { ...project.regular, [item.kind]: true };
  if (item.kind === "cover") {
    regular.coverUrl = item.url || undefined;
  } else {
    const { name, bio, avatar, showName, showBio, showAvatar } = item;
    regular.authorContent = { name, bio, avatar };
    regular.authorName = showName;
    regular.authorBio = showBio;
    regular.authorAvatar = showAvatar;
  }
  return { ...project, regular };
}

// The empty cover URL is a one-shot request to restore the current theme.
export function selectLongContent(
  project: DojoProject,
  item: LongContent,
): DojoProject {
  if (isRegularLongContent(project)) return selectRegularContent(project, item);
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
  if (!supportsLongContent(project)) return project;
  let next = project;
  for (const item of library.items) {
    if (
      item.kind === "author" &&
      isRegularLongContent(project) &&
      project.byline
    )
      continue;
    if (item.id === library.defaults[item.kind])
      next = selectLongContent(next, item);
  }
  return next;
}

export function resetRegularContentEdits(
  previous: GraphDocument,
  live: GraphDocument,
  kinds: ReadonlySet<ContentKind>,
): GraphDocument {
  // Explicit selection replaces the old content through the normal layout merge.
  const before = new Map(previous.nodes.map((node) => [node.id, node]));
  return {
    ...live,
    nodes: live.nodes.map((node) => {
      const former = before.get(node.id);
      if (!former) return node;
      const properties = { ...node.properties };
      if (
        (kinds.has("cover") && regularContentField(node.id, "cover")) ||
        (kinds.has("author") && regularContentField(node.id, "avatar"))
      ) {
        const original = former.properties.image;
        if (properties.image && original) {
          properties.image = {
            ...properties.image,
            url: original.url,
            fit: original.fit,
          };
        }
      } else if (
        kinds.has("author") &&
        (regularContentField(node.id, "author") ||
          regularContentField(node.id, "bio"))
      ) {
        properties.text = former.properties.text;
      } else return node;
      return { ...node, properties };
    }),
  };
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
