import { shallowReactive, toRaw } from "vue";
import type { DojoEntry, DojoInput, DojoProject } from "@/types/dojo";
import type { GraphDocument, GraphNode } from "@/ts/schema";
import { createTeamCodeQr } from "./teamCodeQr";
import { dojoEntry } from "./dojoProject";

async function digest(code: string) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(code.trim()),
  );
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

export function dojoQrUrl(node: GraphNode) {
  const props = node.properties;
  const url = props.image?.url;
  if (
    props.templateBinding?.kind === "teamQr" &&
    url?.startsWith("data:image/png;base64,")
  )
    return url;
}

// The in-memory cache belongs to one store. Imported JSON never consults a
// previous workspace's cache, even when a file reuses the same entry IDs.
export function createDojoSources() {
  const images = shallowReactive(
    new WeakMap<object, { fingerprint?: string; url: string }>(),
  );
  function image(entry: DojoEntry) {
    const saved = images.get(toRaw(entry.source));
    if (saved?.fingerprint === entry.fingerprint) return saved?.url;
  }
  function remember(entry: DojoEntry, url: string) {
    images.set(toRaw(entry.source), { fingerprint: entry.fingerprint, url });
  }
  async function lookup(entries: DojoEntry[], code: string) {
    if (!entries.length) return [];
    const fingerprint = await digest(code);
    return entries.filter((entry) => entry.fingerprint === fingerprint);
  }
  async function append(current: DojoEntry[], inputs: DojoInput[]) {
    const entries = [...current];
    for (const input of inputs) {
      const code = input.code.trim();
      const fingerprint = await digest(code);
      const { url, modules } = await createTeamCodeQr(code);
      const entry = { ...dojoEntry(input), fingerprint, qrModules: modules };
      entries.push(entry);
      remember(entry, url);
    }
    return { entries };
  }
  function urls(project: DojoProject, graph?: GraphDocument, cache = true) {
    const output = new Map<string, string>();
    const byId = new Map(
      project.entries
        .filter((e) => !e.edited || e.fingerprint || e.qrModules)
        .map((e) => [e.id, e]),
    );
    for (const [id, entry] of byId) {
      const url = image(entry);
      if (url) output.set(id, url);
    }
    if (output.size === byId.size) return output;
    for (const node of graph?.nodes ?? []) {
      const id =
        node.properties?.meta?.dojoEntryId ??
        node.properties?.meta?.teamCardId ??
        "";
      const entry = byId.get(id);
      const url = dojoQrUrl(node);
      if (entry && url && !output.has(id)) {
        output.set(id, url);
        if (cache) remember(entry, url);
      }
    }
    return output;
  }
  function carry(
    previous: DojoProject,
    next: DojoProject,
    previousImages: ReadonlyMap<string, string>,
  ) {
    const old = new Map(previous.entries.map((entry) => [entry.id, entry]));
    for (const entry of next.entries) {
      const prior = old.get(entry.id);
      const url = previousImages.get(entry.id);
      // Edits can replace the projection while retaining the same original code.
      if (
        url &&
        prior &&
        (entry.fingerprint || entry.qrModules) &&
        entry.fingerprint === prior.fingerprint &&
        !image(entry)
      )
        remember(entry, url);
    }
  }
  // Visible QR images already travel with their canvas nodes. Only write
  // detached PNGs, scoped to the exact entry and original-code fingerprint.
  function hiddenImages(project: DojoProject, graph: GraphDocument) {
    const saved: Record<string, string> = {};
    const drawn = new Set<string>();
    for (const node of graph.nodes) {
      const meta = node.properties?.meta;
      const id = meta?.dojoEntryId ?? meta?.teamCardId;
      if (id && dojoQrUrl(node)) drawn.add(id);
    }
    for (const entry of project.entries) {
      if (drawn.has(entry.id)) continue;
      const url = image(entry);
      if (url) saved[`${entry.id}:${entry.fingerprint ?? ""}`] = url;
    }
    return Object.keys(saved).length ? saved : undefined;
  }

  function restoreHidden(
    project: DojoProject,
    saved: unknown,
    graph: GraphDocument,
  ) {
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return;
    const drawn = urls(project, graph);
    for (const entry of project.entries) {
      if (drawn.has(entry.id) || (!entry.fingerprint && !entry.qrModules))
        continue;
      const key = `${entry.id}:${entry.fingerprint ?? ""}`;
      const url = (saved as Record<string, unknown>)[key];
      if (
        typeof url === "string" &&
        /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(url)
      )
        remember(entry, url);
    }
  }

  return { append, urls, lookup, carry, hiddenImages, restoreHidden };
}
