import { toRaw } from "vue";
import type { DojoEntry, DojoInput, DojoProject } from "@/types/dojo";
import type { GraphDocument } from "@/ts/schema";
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

// QR material is scoped to a live source. Only an explicitly visible QR is
// saved as a normal image. Reuse the local projection for a known QR.
export function createDojoSources() {
  const images = new WeakMap<object, string>();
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
        const url =
          images.get(toRaw(stored[0].source)) ??
          (await createTeamCodeQr(code)).url;
        for (const row of stored) images.set(toRaw(row.source), url);
        first ??= stored[0].id;
        restored++;
        continue;
      }
      const { url, modules } = await createTeamCodeQr(code);
      const entry = { ...dojoEntry(input), fingerprint, qrModules: modules };
      entries.push(entry);
      first ??= entry.id;
      images.set(entry.source, url);
      for (const row of stored) images.set(toRaw(row.source), url);
    }
    return { entries, restored, first };
  }
  function urls(project: DojoProject, graph: GraphDocument) {
    const output = new Map<string, string>();
    const byId = new Map(
      project.entries
        .filter((e) => !e.edited)
        .map((e) => [e.id, toRaw(e.source)]),
    );
    for (const node of graph.nodes) {
      const key = byId.get(
        node.properties?.meta?.dojoEntryId ??
          node.properties?.meta?.teamCardId ??
          "",
      );
      const url = node.properties?.image?.url;
      if (
        key &&
        !images.has(key) &&
        node.properties.templateBinding?.kind === "teamQr" &&
        url?.startsWith("data:image/png;base64,")
      )
        images.set(key, url);
    }
    for (const [id, key] of byId) {
      const url = images.get(key);
      if (url) output.set(id, url);
    }
    return output;
  }
  return { append, urls, lookup };
}
