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
    if (!entries.length) return;
    const fingerprint = await digest(code);
    return entries.find(
      (entry) => !entry.edited && entry.fingerprint === fingerprint,
    );
  }
  async function append(
    current: DojoEntry[],
    inputs: DojoInput[],
    restoreExisting = false,
  ) {
    const entries = [...current];
    let restored = 0;
    let first: string | undefined;
    for (const input of inputs) {
      const code = input.code.trim();
      const fingerprint = await digest(code);
      // A regular canvas may use several cards based on the same code.
      // A hidden QR reattached after reloading must not create an extra card.
      const stored = current.filter(
        (e) => !e.edited && e.fingerprint === fingerprint,
      );
      if (stored.length && restoreExisting) {
        const url = image(stored[0]) ?? (await createTeamCodeQr(code)).url;
        for (const row of stored) remember(row, url);
        first ??= stored[0].id;
        restored++;
        continue;
      }
      const { url, modules } = await createTeamCodeQr(code);
      const entry = { ...dojoEntry(input), fingerprint, qrModules: modules };
      entries.push(entry);
      first ??= entry.id;
      remember(entry, url);
      for (const row of stored) remember(row, url);
    }
    return { entries, restored, first };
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
        entry.fingerprint &&
        entry.fingerprint === prior?.fingerprint &&
        !image(entry)
      )
        remember(entry, url);
    }
  }
  return { append, urls, lookup, carry };
}
