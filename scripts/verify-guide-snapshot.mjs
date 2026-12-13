// Workspace-only check. The local decoder stays outside the client build.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { JSDOM } from "jsdom";

const root = new URL("../", import.meta.url);
const dist = new URL("../onmyoji-data/dist/", root);
const read = async (url) => JSON.parse(await readFile(url, "utf8"));
const version = await read(new URL("v1/version.json", dist));
const { targets } = await read(new URL(version.objects.scenes, dist));
const catalog = await readFile(new URL(version.objects.assetCatalog, dist));
const { inspectTeamCode } = await import(
  new URL("../onmyoji-api/src/team-inspection.js", root)
);
const dom = new JSDOM("<body></body>");
globalThis.document = dom.window.document;
globalThis.NodeFilter = dom.window.NodeFilter;
const server = await createServer({
  root: fileURLToPath(root),
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
});
try {
  const load = (path) => server.ssrLoadModule("/src/" + path + ".ts");
  const { loadAssetCatalog } = await load("configs/assetCatalog");
  await loadAssetCatalog(
    "data:application/json;base64," + catalog.toString("base64"),
  );
  const { createOriginalTemplates, originalIds } = await load(
    "configs/originals/index",
  );
  const { adaptTeamCodeDocument } = await load("utils/teamTemplateImport");
  const { instantiateTeamTemplate, validateTemplateGraph } =
    await load("utils/teamTemplate");
  const { createTeamCodeQrDataUrl } = await load("utils/teamCodeQr");
  const { guideMemberNames, guideSummary } = await load("utils/guideSummary");
  const { memberSource } = await load("utils/displayFields");
  const { guideSoulDisplay, isPanelField, resolvePresentation } = await load(
    "utils/guidePresentation",
  );
  const binding = (node) => node.properties.templateBinding;
  const visible = (node) => node.properties.meta?.visible !== false;
  const normalize = (text) => text.replace(/\s+/gu, "");
  const scratch = document.createElement("div");
  const text = (node) => {
    if (!node || !visible(node)) return "";
    const { content = "", rich } = node.properties.text ?? {};
    if (!rich) return normalize(content);
    scratch.innerHTML = content;
    return normalize(scratch.textContent);
  };

  // Use the same starting designs as the offline reader and the shareable pack.
  const templates = createOriginalTemplates();
  assert.equal(templates.length, 6);
  assert.deepEqual(
    templates.map((t) => t.id),
    originalIds,
  );
  assert.equal(new Set(originalIds).size, 6);
  const rawOptions = {
    mode: "original",
    names: "full",
    suits: "text",
    details: "member",
    speed: "both",
  };
  const counts = { teams: 0, seven: 0, cards: 0, qr: 0, rawCards: 0 };

  for (const target of targets) {
    if (!target.enabled || target.source !== "team-code") continue;
    const source = inspectTeamCode(target.code);
    const { data } = adaptTeamCodeDocument(source, target.code);
    const teamQr = await createTeamCodeQrDataUrl(target.code);
    const input = { ...data, teamQr };
    const frozen = JSON.stringify(input);
    const expected = target.lineupDescription.members.map((m) => [
      m.slot,
      m.id == null ? null : m.kind + ":" + m.id,
    ]);
    assert.equal(data.members.length, source.slotCount, target.id);
    assert.equal(input.teamCode, target.code, target.id);
    counts.teams++;
    if (source.slotCount === 7) counts.seven++;

    const names = guideMemberNames(data, "full");
    const rawSpeed = data.members
      .flatMap((m, slot) =>
        slot && m.occupied && !m.yuhunDisabled && m.fields?.speed
          ? [names[slot] + " " + m.fields.speed.replace(/^速度 /, "")]
          : [],
      )
      .join("；");
    const rawSummary = guideSummary(data, "original", "full").text;

    for (const template of templates) {
      for (const [variant, options] of [
        ["默认", template.presentation],
        ["原始明细", rawOptions],
      ]) {
        const label = [target.id, template.name, variant].join(" / ");
        const prefs = resolvePresentation(template.graph, options);
        const { graph } = instantiateTeamTemplate(
          template,
          input,
          prefs.mode,
          prefs,
        );
        validateTemplateGraph(graph, {
          requiredMainSlots: data.members.map((_, i) => i),
        });
        const qr = graph.nodes.filter((n) => binding(n)?.kind === "teamQr");
        assert.equal(qr.length, 1, label);
        assert.ok(visible(qr[0]), label);
        assert.equal(qr[0].properties.image?.url, teamQr, label);
        const souls = guideSoulDisplay(graph, data, prefs.suits);
        const actual = [];

        for (const node of graph.nodes) {
          const b = binding(node);
          if (b?.kind === "asset") {
            const member = data.members[b.slot];
            const asset = node.properties.selectedAsset;
            if (b.role === "main") {
              assert.equal(visible(node), !!member?.occupied, label);
              assert.equal(asset?.avatar, member?.main?.avatar, label);
              if (member?.occupied) assert.ok(asset?.avatar, label);
              if (member) actual.push([b.slot, asset?.assetId ?? null]);
            } else if (b.role === "yuhun") {
              const shown = souls.showIcon(b.slot, b.index);
              assert.equal(visible(node), shown, label);
              assert.equal(
                asset?.assetId,
                shown ? member.yuhun[b.index].assetId : undefined,
                label,
              );
            }
          } else if (b?.kind === "text") {
            assert.equal(
              text(node),
              normalize(data[b.field] || b.emptyText || ""),
              label,
            );
          } else if (options === rawOptions && b?.kind === "display") {
            let value = memberSource(data, b);
            if (b.field === "name") value = names[b.slot] ?? "";
            if (b.field === "summary")
              value = prefs.details === "member" ? "" : rawSummary;
            if (b.field === "speedChain") value = rawSpeed;
            if (prefs.details === "team" && isPanelField(b.field)) value = "";
            if (value) {
              assert.equal(
                text(node),
                normalize((b.prefix ?? "") + value + (b.suffix ?? "")),
                label + " / " + b.field + " / " + b.slot,
              );
            } else if (!b.emptyText) {
              assert.equal(text(node), "", label + " / " + b.field);
            }
          }
        }
        assert.deepEqual(
          actual.sort(([a], [b]) => a - b),
          expected,
          label,
        );
        assert.equal(
          JSON.stringify(input),
          frozen,
          label + " modified the source",
        );
        if (options === rawOptions) counts.rawCards++;
        else counts.cards++;
        counts.qr++;
      }
    }
  }
  assert.ok(
    counts.teams > counts.seven && counts.seven > 0,
    "Missing team coverage",
  );
  assert.equal(counts.cards, counts.teams * templates.length);
  assert.equal(counts.rawCards, counts.cards);
  assert.equal(counts.qr, counts.cards + counts.rawCards);
  console.log("Guide snapshot verified", version.versions.scenes, counts);
} finally {
  await server.close();
  dom.window.close();
}
