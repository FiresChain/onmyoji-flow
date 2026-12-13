import { beforeEach, describe, expect, it, vi } from "vitest";
import { useTeamTemplates } from "@/components/composables/useTeamTemplates";
import { createBuiltinTeamTemplates } from "@/configs/teamTemplates";
import {
  captureTeamTemplate,
  cloneTemplateValue,
  instantiateTeamTemplate,
} from "@/utils/teamTemplate";
import {
  TEAM_TEMPLATE_STORAGE_KEY,
  writeTeamTemplateLibrary,
} from "@/utils/teamTemplateStorage";
import { getLogicFlowInstance } from "@/ts/useLogicFlow";
import type { GraphNode } from "@/ts/schema";
import {
  decodeTeamCodeFromQrImage,
  fetchTeamCodeImportSource,
} from "@/utils/teamCodeService";
import { createTeamCodeQrDataUrl } from "@/utils/teamCodeQr";
import { createLegacyTemplates } from "./fixtures/legacyTemplates";

vi.mock("@/ts/useLogicFlow", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/ts/useLogicFlow")>()),
  getLogicFlowInstance: vi.fn(),
}));
vi.mock("@/utils/teamCodeService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/utils/teamCodeService")>()),
  decodeTeamCodeFromQrImage: vi.fn(),
  fetchTeamCodeImportSource: vi.fn(),
}));
vi.mock("@/utils/teamCodeQr", () => ({ createTeamCodeQrDataUrl: vi.fn() }));
vi.mock("@/configs/assetCatalog", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/configs/assetCatalog")>()),
  getAssetDataSource: vi.fn().mockReturnValue([]),
}));

const trialResponse = (teamName: string, slotCount: 6 | 7) => ({
  teamName,
  slotCount,
  formation: {
    version: 1,
    teamDescription: "试排专用阵容描述",
    members: Array.from({ length: slotCount }, (_, index) => ({
      index,
      kind: index === 0 ? "onmyoji" : "shikigami",
      id: index === 0 ? 10 : 801 + index,
      occupied: true,
    })),
  },
});

const cardPng = "data:image/png;base64,iVBORw0KGgo=";
const cardQr = (id: string, teamCardId?: string): GraphNode => ({
  id,
  type: "imageNode",
  x: 120,
  y: 120,
  properties: {
    style: { width: 180, height: 180 },
    templateBinding: { kind: "teamQr" },
    image: { url: cardPng },
    meta: teamCardId ? { teamCardId } : undefined,
  },
});

const createCustomBrief = () => ({
  ...createLegacyTemplates().find((item) => item.id === "builtin-brief")!,
  id: "fixture-brief",
});

const storeCustomBrief = () => {
  const template = createCustomBrief();
  writeTeamTemplateLibrary({
    templates: [template],
    defaultId: "builtin-moon",
  });
  return template;
};

const setup = () => {
  const graph = createLegacyTemplates()[0].graph;
  const scope = Symbol();
  const lf = { getGraphRawData: () => graph, getNodeModelById: () => null };
  const showMessage = vi.fn();
  const options = {
    logicFlowScope: scope,
    filesStore: {
      activeFileId: "f",
      getTab: () => ({ name: "我的阵容" }),
      addGraphTab: vi.fn(),
    },
    showMessage,
    refreshLogicFlowCanvas: vi.fn(),
    formationValidation: () => false,
  };
  return { graph, scope, lf, options, showMessage };
};

describe("template controllers", () => {
  beforeEach(() => {
    localStorage.removeItem(TEAM_TEMPLATE_STORAGE_KEY);
    vi.clearAllMocks();
    vi.mocked(fetchTeamCodeImportSource).mockReset();
    vi.mocked(decodeTeamCodeFromQrImage).mockReset();
    vi.mocked(createTeamCodeQrDataUrl).mockReset();
  });

  it("isolates draft and active selection per editor while merging shared saved templates", () => {
    const first = setup();
    const second = setup();
    vi.mocked(getLogicFlowInstance).mockImplementation(
      (scope) => (scope === first.scope ? first.lf : second.lf) as any,
    );
    const a = useTeamTemplates(first.options);
    const b = useTeamTemplates(second.options);
    a.setDefault("builtin-sakura");
    expect(a.selectedId.value).toBe("builtin-sakura");
    expect(b.selectedId.value).toBe("builtin-moon");
    const original = cloneTemplateValue(first.graph);
    a.openCapture();
    b.openCapture();
    a.draftGraph.value.nodes[0].x = 555;
    expect(b.draftGraph.value.nodes[0].x).not.toBe(555);
    expect(first.graph).toEqual(original);
    a.draftName.value = "A";
    a.saveCapture();
    b.draftName.value = "B";
    b.saveCapture();
    expect(
      b.templates.value.filter((item) => ["A", "B"].includes(item.name)),
    ).toHaveLength(2);
    expect(first.options.refreshLogicFlowCanvas).not.toHaveBeenCalled();
  });

  it("saves a reusable design from import settings without changing the library default or writing to the canvas", () => {
    const ctx = setup();
    const brief = storeCustomBrief();
    const c = useTeamTemplates({
      ...ctx.options,
      presentation: () => ({
        mode: "suggested",
        details: "team",
        speed: "chain",
        suits: "icons",
        names: "short",
      }),
    });
    c.chooseForImport(brief.id);
    expect(c.saveImportStyle("  ")).toBe(false);
    expect(c.saveImportStyle("手机常用")).toBe(true);
    const saved = c.selectedTemplate.value!;
    expect(saved.id).not.toBe(brief.id);
    expect(saved.presentation).toMatchObject({
      details: "team",
      speed: "chain",
      suits: "icons",
    });
    expect(c.defaultId.value).toBe("builtin-moon");
    expect(ctx.options.filesStore.addGraphTab).not.toHaveBeenCalled();
    const next = useTeamTemplates(setup().options);
    next.chooseForImport(saved.id);
    expect(next.selectedTemplate.value?.presentation).toEqual(
      saved.presentation,
    );
    expect(JSON.stringify(saved)).not.toContain("data:image/png");
  });
  it("recaptures each card's own display order after a workspace round trip without saving source QR data", () => {
    const ctx = setup();
    const c = useTeamTemplates(ctx.options);
    const tpl = createCustomBrief();
    const graph = instantiateTeamTemplate(
      tpl,
      {
        teamName: "小队",
        teamDescription: "",
        teamCode: "#TA#tmp",
        teamQr: "data:image/png;base64,x",
        members: Array.from({ length: 6 }, (_, i) => ({
          occupied: true,
          main: {
            assetId: String(i),
            library: i ? "shikigami" : "onmyoji",
            name: "成员" + i,
          },
          yuhun: [],
          skill: [],
          fields: {
            metric: "攻击",
            highestStat: i === 1 ? "攻击最高" : undefined,
          },
        })),
      },
      "exact",
      { details: "focus", focus: ["crit", "highestStat"], speed: "chain" },
    ).graph;
    vi.mocked(getLogicFlowInstance).mockReturnValue({
      ...ctx.lf,
      getGraphRawData: () => JSON.parse(JSON.stringify(graph)),
    } as any);
    c.openCapture();
    expect(c.draftPresentation.value).toMatchObject({
      details: "focus",
      focus: ["crit", "highestStat"],
      speed: "chain",
      mode: "exact",
    });
    c.saveCapture();
    expect(c.managedTemplate.value?.presentation?.focus).toEqual([
      "crit",
      "highestStat",
    ]);
    expect(JSON.stringify(c.managedTemplate.value)).not.toContain("#TA#tmp");
    expect(JSON.stringify(c.managedTemplate.value)).not.toContain(
      "data:image/png",
    );
    expect(JSON.stringify(c.managedTemplate.value)).not.toContain(
      "guidePresentation",
    );
  });
  it("preserves the existing document when no template is selected", () => {
    const controller = useTeamTemplates(setup().options);
    controller.chooseForImport("");
    const root = { fileList: [{ graphRawData: { nodes: [], edges: [] } }] };

    expect(controller.prepareTeamCodeImport(root, "#TA#CODE")).toEqual({
      rootDocument: root,
      warnings: [],
    });
  });

  it("lets a manually bound resource replace an inferred empty prototype", () => {
    const context = setup();
    const graph = context.graph;
    const original = graph.nodes.find((node) => node.id === "secondary-1-0")!;
    delete original.properties.templateBinding;
    const group = graph.nodes.find((node) => node.id === "member-1")!;
    group.children = [];
    group.properties.children = [];
    graph.nodes = graph.nodes.filter((node) => node.id !== "secondary-1-1");
    vi.mocked(getLogicFlowInstance).mockReturnValue(context.lf as any);
    const controller = useTeamTemplates(context.options);
    controller.openCapture();
    expect(
      controller.draftGraph.value.nodes.find((node) => node.id === original.id)
        ?.properties.templateBinding,
    ).toBeUndefined();
    controller.updateBinding(original.id, {
      kind: "asset",
      slot: 1,
      role: "yuhun",
      index: 0,
    });
    const matching = controller.draftGraph.value.nodes.filter((node) => {
      const b = node.properties.templateBinding;
      return b?.kind === "asset" && b.slot === 1 && b.role === "yuhun";
    });
    expect(matching).toHaveLength(1);
    controller.saveCapture();
    expect(context.showMessage).toHaveBeenLastCalledWith(
      "success",
      "阵容模板已保存",
    );
  });

  it("starts capture on the onmyoji field instead of a preceding fixed decoration", () => {
    const context = setup();
    const decoration = cloneTemplateValue(context.graph.nodes[0]);
    decoration.id = "fixed-decoration";
    decoration.properties.templateBinding = { kind: "fixed" };
    context.graph.nodes.unshift(decoration);
    vi.mocked(getLogicFlowInstance).mockReturnValue(context.lf as any);
    const controller = useTeamTemplates(context.options);

    controller.openCapture();

    expect(controller.selectedDraftNodeId.value).toBe("main-0");
  });

  it("captures a selected shikigami member group as a repeatable layout", () => {
    const context = setup();
    vi.mocked(getLogicFlowInstance).mockReturnValue(context.lf as any);
    const controller = useTeamTemplates(context.options);
    controller.openCapture();
    controller.setMemberLayoutMode("repeat");
    expect(controller.draftMemberLayout.value.mode).toBe("repeat");
    controller.saveCapture();
    const saved = controller.templates.value.find(
      (template) => template.name === "我的阵容",
    )!;
    expect(saved.memberLayout).toMatchObject({
      mode: "repeat",
      direction: "horizontal",
      gap: 12,
    });
    expect(
      saved.graph.nodes.filter(
        (node) => node.properties.templateBinding?.kind === "member",
      ),
    ).toHaveLength(2);
  });

  it("tries the current unsaved draft in six and seven slots without changing editor state", () => {
    const context = setup();
    vi.mocked(getLogicFlowInstance).mockReturnValue(context.lf as any);
    const controller = useTeamTemplates(context.options);
    controller.openCapture();
    controller.setMemberLayoutMode("repeat");
    const before = cloneTemplateValue(controller.draftGraph.value);
    const selected = controller.selectedDraftNodeId.value;
    const initialSaved = controller.templates.value.length;

    const six = controller.previewCapture(6);
    const seven = controller.previewCapture(7);
    expect(six.error).toBe("");
    expect(seven.error).toBe("");
    for (const [result, count] of [
      [six, 6],
      [seven, 7],
    ] as const) {
      const slots = result.graph!.nodes.flatMap((node) => {
        const binding = node.properties.templateBinding;
        return binding?.kind === "asset" && binding.role === "main"
          ? [binding.slot]
          : [];
      });
      expect(slots).toEqual(
        expect.arrayContaining(Array.from({ length: count }, (_, i) => i)),
      );
    }
    expect(controller.draftGraph.value).toEqual(before);
    expect(controller.selectedDraftNodeId.value).toBe(selected);
    expect(controller.templates.value).toHaveLength(initialSaved);
    expect(context.options.filesStore.addGraphTab).not.toHaveBeenCalled();

    const prototype = controller.draftGraph.value.nodes.find((node) => {
      const binding = node.properties.templateBinding;
      return (
        binding?.kind === "asset" &&
        binding.slot === 1 &&
        binding.role === "main"
      );
    })!;
    prototype.x! += 42;
    const updated = controller.previewCapture(6);
    const memberX = (result: typeof six) =>
      result.graph!.nodes.find((node) => {
        const binding = node.properties.templateBinding;
        return (
          binding?.kind === "asset" &&
          binding.slot === 1 &&
          binding.role === "main"
        );
      })!.x;
    expect(updated.error).toBe("");
    expect(memberX(updated)).toBe(memberX(six)! + 42);
  });

  it("applies a plain text speed-chain binding in the unsaved trial", () => {
    const context = setup();
    vi.mocked(getLogicFlowInstance).mockReturnValue(context.lf as any);
    const controller = useTeamTemplates(context.options);
    controller.openCapture();
    const text = controller.draftGraph.value.nodes.find((node) => {
      const binding = node.properties.templateBinding;
      return (
        node.type === "textNode" &&
        binding?.kind === "text" &&
        binding.field === "teamDescription"
      );
    })!;
    const original = text.properties.text?.content;
    controller.bindTemplateField({ kind: "guide", field: "speed" }, text.id);

    const trial = controller.previewCapture(6);
    expect(trial.error).toBe("");
    const speed = trial.graph!.nodes.find((node) => {
      const binding = node.properties.templateBinding;
      return binding?.kind === "guide" && binding.field === "speed";
    });
    expect(speed?.properties.text?.content).toContain("168");
    expect(speed?.properties.text?.content).not.toBe(original);
    expect(
      controller.draftGraph.value.nodes.find((node) => node.id === text.id)
        ?.properties.templateBinding,
    ).toEqual({ kind: "guide", field: "speed" });
  });

  it("tries six and seven slots with matching soul icons and text and a distinct disabled member", () => {
    const context = setup();
    const template = createCustomBrief();
    vi.mocked(getLogicFlowInstance).mockReturnValue({
      ...context.lf,
      getGraphRawData: () => template.graph,
    } as any);
    const controller = useTeamTemplates(context.options);
    controller.openCapture();
    controller.draftPresentation.value = { mode: "original", suits: "both" };

    for (const count of [6, 7] as const) {
      const trial = controller.previewCapture(count);
      expect(trial.error).toBe("");
      const visible = trial.graph!.nodes.filter(
        (node) => node.properties.meta?.visible !== false,
      );
      const portraitAssets = visible.flatMap((node) => {
        const binding = node.properties.templateBinding;
        return binding?.kind === "asset" && binding.role === "main"
          ? [node.properties.selectedAsset?.assetId]
          : [];
      });
      expect(portraitAssets).toHaveLength(count);
      expect(new Set(portraitAssets).size).toBe(count);
      if (count === 7) {
        expect(portraitAssets).toContain("341");
        const disabled = visible.find((node) => {
          const binding = node.properties.templateBinding;
          return (
            binding?.kind === "memberText" &&
            binding.slot === 6 &&
            binding.field === "metric"
          );
        });
        expect(disabled?.properties.text?.content).toBe("配装关闭");
      }
      const icons = visible.filter((node) => {
        const binding = node.properties.templateBinding;
        return binding?.kind === "asset" && binding.role === "yuhun";
      });
      expect(icons).toHaveLength(10);
      for (const icon of icons) {
        const binding = icon.properties.templateBinding!;
        if (binding.kind !== "asset") throw new Error("御魂图标未绑定");
        expect(binding.slot).toBeLessThan(6);
        expect(icon.properties.selectedAsset?.avatar).toMatch(
          /\/assets\/Yuhun\/\d+\.png$/,
        );
        const sets = visible.find((node) => {
          const target = node.properties.templateBinding;
          return (
            target?.kind === "memberText" &&
            target.field === "sets" &&
            target.slot === binding.slot
          );
        });
        expect(sets?.properties.text?.content).toContain(
          icon.properties.selectedAsset?.name,
        );
      }
    }
  });

  it.each([6, 7] as const)(
    "tries a real %i-slot code without replacing the design or persisting the trial",
    async (count) => {
      const context = setup();
      const template = createCustomBrief();
      const graph = cloneTemplateValue(template.graph);
      vi.mocked(getLogicFlowInstance).mockReturnValue({
        ...context.lf,
        getGraphRawData: () => graph,
      } as any);
      const code = "#TA#trial";
      const teamName = "试排专用阵容";
      const image = new File([], "trial.png", { type: "image/png" });
      const qrUrl = "data:image/png;base64,trial-only";
      vi.mocked(decodeTeamCodeFromQrImage).mockResolvedValue(code);
      vi.mocked(fetchTeamCodeImportSource).mockResolvedValue(
        trialResponse(teamName, count),
      );
      vi.mocked(createTeamCodeQrDataUrl).mockResolvedValue(qrUrl);

      const c = useTeamTemplates(context.options);
      c.openCapture();
      const before = JSON.stringify(c.draftGraph.value);
      expect(c.previewCapture(6).graph).not.toBeNull();
      expect(c.previewCapture(7).graph).not.toBeNull();
      c.trialSource.value = "code";
      if (count === 6) c.setTrialQrFile(image);
      else c.setTrialCode(`  ${code}  `);
      expect(c.previewCapture().graph).toBeNull();
      expect(decodeTeamCodeFromQrImage).not.toHaveBeenCalled();
      expect(fetchTeamCodeImportSource).not.toHaveBeenCalled();

      await c.submitTrial();
      expect(fetchTeamCodeImportSource).toHaveBeenCalledTimes(1);
      expect(fetchTeamCodeImportSource).toHaveBeenCalledWith(code, undefined);
      if (count === 6)
        expect(decodeTeamCodeFromQrImage).toHaveBeenCalledWith(image);
      expect(c.trialSample.value?.teamName).toBe(teamName);
      expect(c.trialSample.value?.members).toHaveLength(count);
      expect(c.trialSample.value?.teamCode).toBe("");
      const initial = c.previewCapture();
      expect(initial.error).toBe("");
      expect(
        initial.graph?.nodes.find(
          (node) => node.properties.templateBinding?.kind === "teamQr",
        )?.properties.image?.url,
      ).toBe(qrUrl);
      const visiblePortraits = initial.graph?.nodes.filter((node) => {
        const binding = node.properties.templateBinding;
        return (
          binding?.kind === "asset" &&
          binding.role === "main" &&
          node.properties.meta?.visible !== false
        );
      });
      expect(visiblePortraits).toHaveLength(count);
      expect(
        visiblePortraits?.map((node) => node.properties.selectedAsset?.assetId),
      ).toContain(`shikigami:${800 + count}`);

      c.draftPresentation.value = { mode: "original" };
      expect(
        c
          .previewCapture()
          .graph?.nodes.find(
            (node) => node.properties.templateBinding?.kind === "team",
          )?.properties.meta?.guidePresentation?.mode,
      ).toBe("original");
      await c.submitTrial();
      expect(fetchTeamCodeImportSource).toHaveBeenCalledTimes(1);
      expect(createTeamCodeQrDataUrl).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(c.draftGraph.value)).toBe(before);
      expect(graph).toEqual(template.graph);
      expect(context.options.filesStore.addGraphTab).not.toHaveBeenCalled();
      expect(context.options.refreshLogicFlowCanvas).not.toHaveBeenCalled();
      expect(localStorage.getItem(TEAM_TEMPLATE_STORAGE_KEY)).toBeNull();

      c.saveCapture();
      const saved = localStorage.getItem(TEAM_TEMPLATE_STORAGE_KEY);
      expect(saved).not.toBeNull();
      for (const temporary of [code, teamName, "试排专用阵容描述", qrUrl])
        expect(saved).not.toContain(temporary);
      expect(c.trialCode.value).toBe("");
      expect(c.trialQrFile.value).toBeUndefined();
      expect(c.trialSource.value).toBe(6);
    },
  );

  it("starts a real trial from the card's QR only on demand without retaining the team code", async () => {
    const context = setup();
    const template = createCustomBrief();
    const graph = cloneTemplateValue(template.graph);
    const qr = graph.nodes.find(
      (node) => node.properties.templateBinding?.kind === "teamQr",
    )!;
    qr.properties.image = { url: cardPng };
    const canvasBefore = JSON.stringify(graph);
    vi.mocked(getLogicFlowInstance).mockReturnValue({
      ...context.lf,
      getGraphRawData: () => graph,
    } as any);
    vi.mocked(decodeTeamCodeFromQrImage).mockImplementation(async (file) => {
      expect(file.type).toBe("image/png");
      expect(await file.arrayBuffer()).toEqual(
        Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10).buffer,
      );
      return "#TA#from-card";
    });
    vi.mocked(fetchTeamCodeImportSource).mockResolvedValue(
      trialResponse("本卡队伍", 7),
    );
    vi.mocked(createTeamCodeQrDataUrl).mockResolvedValue(cardPng);

    const c = useTeamTemplates(context.options);
    c.openTrial();
    expect(c.canTrialCard.value).toBe(true);
    expect(c.trialSource.value).toBe(6);
    expect(decodeTeamCodeFromQrImage).not.toHaveBeenCalled();
    expect(fetchTeamCodeImportSource).not.toHaveBeenCalled();
    const draftBefore = JSON.stringify(c.draftGraph.value);
    c.trialSource.value = "code";
    c.setTrialCode("#TA#manual-input");
    await c.trialFromCard();

    expect(c.trialSource.value).toBe("code");
    expect(c.trialCode.value).toBe("");
    expect(fetchTeamCodeImportSource).toHaveBeenCalledExactlyOnceWith(
      "#TA#from-card",
      undefined,
    );
    expect(c.trialSample.value).toMatchObject({
      teamName: "本卡队伍",
      teamCode: "",
    });
    expect(c.trialSample.value?.members).toHaveLength(7);
    expect(c.previewCapture().error).toBe("");
    expect(JSON.stringify(c.draftGraph.value)).toBe(draftBefore);
    expect(JSON.stringify(graph)).toBe(canvasBefore);
    expect(localStorage.getItem(TEAM_TEMPLATE_STORAGE_KEY)).toBeNull();

    c.saveCapture();
    const saved = localStorage.getItem(TEAM_TEMPLATE_STORAGE_KEY);
    expect(saved).not.toBeNull();
    for (const temporary of ["#TA#from-card", "#TA#manual-input", cardPng])
      expect(saved).not.toContain(temporary);
    expect(c.canTrialCard.value).toBe(false);
  });

  it("uses only the explicitly selected card on a multi-card canvas", async () => {
    const context = setup();
    const first = cardQr("qr-first", "first-card");
    const second = cardQr("qr-second", "second-card");
    second.properties.image!.url = "data:image/png;base64,iVBORw0KGgoB";
    const graph = { nodes: [first, second], edges: [] };
    let selected: GraphNode[] = [];
    vi.mocked(getLogicFlowInstance).mockReturnValue({
      ...context.lf,
      getGraphRawData: () => graph,
      getSelectElements: () => ({ nodes: selected }),
    } as any);
    vi.mocked(decodeTeamCodeFromQrImage).mockImplementation(async (file) => {
      const bytes = new Uint8Array(await file.arrayBuffer());
      expect(bytes).toHaveLength(9);
      expect(bytes[8]).toBe(1);
      return "#TA#second";
    });
    vi.mocked(fetchTeamCodeImportSource).mockResolvedValue(
      trialResponse("第二张卡", 6),
    );
    vi.mocked(createTeamCodeQrDataUrl).mockResolvedValue(cardPng);

    const c = useTeamTemplates(context.options);
    c.openTrial();
    expect(c.captureVisible.value).toBe(false);
    expect(c.canTrialCard.value).toBe(false);
    await c.trialFromCard();
    expect(decodeTeamCodeFromQrImage).not.toHaveBeenCalled();

    selected = [second];
    c.openTrial();
    expect(c.canTrialCard.value).toBe(true);
    await c.trialFromCard();
    expect(fetchTeamCodeImportSource).toHaveBeenCalledExactlyOnceWith(
      "#TA#second",
      undefined,
    );
    expect(c.trialSample.value?.teamName).toBe("第二张卡");
  });

  it("skips fixed, remote, missing and ambiguous QR bindings", async () => {
    const context = setup();
    const fixed = cardQr("fixed");
    fixed.properties.templateBinding = { kind: "fixed" };
    const remote = cardQr("remote");
    remote.properties.image!.url = "https://example.com/qr.png";
    const noImage = cardQr("empty");
    noImage.properties.image = undefined;
    const orphan = cardQr("other-layout");
    const cardWithoutQr = cardQr("stamped-decoration", "active-card");
    cardWithoutQr.properties.templateBinding = { kind: "fixed" };

    const c = useTeamTemplates(context.options);
    for (const nodes of [
      [fixed],
      [remote],
      [noImage],
      [cardQr("dup-a"), cardQr("dup-b")],
      [cardWithoutQr, orphan],
    ]) {
      vi.mocked(getLogicFlowInstance).mockReturnValue({
        ...context.lf,
        getGraphRawData: () => ({ nodes, edges: [] }),
        getSelectElements: () => ({ nodes: [nodes[0]] }),
      } as any);
      c.openTrial();
      expect(c.captureVisible.value).toBe(true);
      expect(c.canTrialCard.value).toBe(false);
      await c.trialFromCard();
      expect(c.trialSource.value).toBe(6);
      c.captureVisible.value = false;
    }
    expect(decodeTeamCodeFromQrImage).not.toHaveBeenCalled();
    expect(fetchTeamCodeImportSource).not.toHaveBeenCalled();
  });

  it("keeps alternate input available after a card error and ignores card reads when its trial is replaced", async () => {
    const context = setup();
    vi.mocked(getLogicFlowInstance).mockReturnValue({
      ...context.lf,
      getGraphRawData: () => ({ nodes: [cardQr("card")], edges: [] }),
    } as any);

    const c = useTeamTemplates(context.options);
    c.openTrial();
    vi.mocked(decodeTeamCodeFromQrImage).mockRejectedValueOnce(
      new Error("二维码不清晰"),
    );
    await c.trialFromCard();
    expect(c.trialSource.value).toBe("code");
    expect(c.trialError.value).toBe("二维码不清晰");

    let finishQr!: (code: string) => void;
    vi.mocked(decodeTeamCodeFromQrImage).mockReturnValueOnce(
      new Promise((resolve) => (finishQr = resolve)),
    );
    const reading = c.trialFromCard();
    expect(c.trialPending.value).toBe(true);
    c.trialSource.value = 7;
    c.captureVisible.value = false;
    expect(c.canTrialCard.value).toBe(false);
    c.openTrial();
    c.trialSource.value = "code";
    c.setTrialCode("#TA#new-manual");
    vi.mocked(fetchTeamCodeImportSource).mockResolvedValue(
      trialResponse("手动输入阵容", 6),
    );
    vi.mocked(createTeamCodeQrDataUrl).mockResolvedValue(cardPng);
    await c.submitTrial();
    finishQr("#TA#stale-card");
    await reading;
    expect(fetchTeamCodeImportSource).toHaveBeenCalledExactlyOnceWith(
      "#TA#new-manual",
      undefined,
    );
    expect(c.trialError.value).toBe("");
    expect(c.trialSample.value?.teamName).toBe("手动输入阵容");
  });

  it("ignores out-of-date QR reads and decoded responses after editing or reopening", async () => {
    const context = setup();
    vi.mocked(getLogicFlowInstance).mockReturnValue(context.lf as any);
    const c = useTeamTemplates(context.options);
    const openRealTrial = () => {
      c.openCapture();
      c.trialSource.value = "code";
    };
    openRealTrial();
    let finishQr!: (code: string) => void;
    vi.mocked(decodeTeamCodeFromQrImage).mockReturnValueOnce(
      new Promise((resolve) => (finishQr = resolve)),
    );
    c.setTrialQrFile(new File([], "stale.png"));
    const reading = c.submitTrial();
    expect(c.trialPending.value).toBe(true);
    c.setTrialCode("#TA#also-stale");
    finishQr("#TA#stale-qr");
    await reading;
    expect(fetchTeamCodeImportSource).not.toHaveBeenCalled();

    let finishService!: (source: ReturnType<typeof trialResponse>) => void;
    vi.mocked(fetchTeamCodeImportSource).mockReturnValueOnce(
      new Promise((resolve) => (finishService = resolve)),
    );
    const decoding = c.submitTrial();
    c.captureVisible.value = false;
    openRealTrial();
    c.setTrialCode("#TA#next");
    vi.mocked(fetchTeamCodeImportSource).mockResolvedValueOnce(
      trialResponse("新阵容", 6),
    );
    vi.mocked(createTeamCodeQrDataUrl).mockResolvedValueOnce(
      "data:image/png;base64,new",
    );
    await c.submitTrial();
    finishService(trialResponse("旧阵容", 7));
    await decoding;
    expect(c.trialSample.value?.teamName).toBe("新阵容");
    expect(c.trialError.value).toBe("");
    expect(c.trialPending.value).toBe(false);
    expect(createTeamCodeQrDataUrl).toHaveBeenCalledTimes(1);
    c.trialSource.value = 7;
    c.trialSource.value = "code";
    expect(c.trialSample.value).toBeUndefined();
    expect(c.trialCode.value).toBe("");
  });

  it("retains author preferences through editing and renamed saves, and discards canceled changes", () => {
    const context = setup();
    const brief = storeCustomBrief();
    const controller = useTeamTemplates(context.options);
    const graph = cloneTemplateValue(brief.graph);
    const lf = { ...context.lf, getGraphRawData: () => graph };
    vi.mocked(getLogicFlowInstance).mockReturnValue(lf as any);
    context.options.filesStore.addGraphTab.mockReturnValue("brief-draft");
    controller.managerId.value = brief.id;
    controller.editManaged();
    context.options.filesStore.activeFileId = "brief-draft";
    controller.openCapture();
    expect(controller.draftPresentation.value).toEqual(brief.presentation);

    const presentation = {
      mode: "exact",
      names: "full",
      suits: "text",
      details: "team",
    } as const;
    controller.draftPresentation.value = presentation;
    const summary = controller.previewCapture(6).graph!.nodes.find((node) => {
      const binding = node.properties.templateBinding;
      return binding?.kind === "guide" && binding.field === "summary";
    });
    expect(summary?.properties.text?.content).toContain("须佐之男");
    controller.saveCapture();
    expect(controller.managedTemplate.value?.presentation).toEqual(
      presentation,
    );
    controller.renameManaged("自己的速览");
    expect(controller.managedTemplate.value?.name).toBe("自己的速览");
    expect(controller.managedTemplate.value?.presentation).toEqual(
      presentation,
    );

    controller.openCapture();
    expect(controller.draftPresentation.value).toEqual(presentation);
    controller.draftPresentation.value.mode = "original";
    controller.captureVisible.value = false;
    controller.openCapture();
    expect(controller.draftPresentation.value).toEqual(presentation);
    expect(brief.presentation).not.toEqual(presentation);
  });

  it("recaptures a vertical prototype from a generated tab and still populates a seventh slot", () => {
    const ctx = setup();
    const c = useTeamTemplates(ctx.options);
    const moon = createBuiltinTeamTemplates().find(
      (item) => item.id === "builtin-moon",
    )!;
    const prototype = moon.graph.nodes.find((node) => {
      const binding = node.properties.templateBinding;
      return binding?.kind === "member" && binding.slot === 1;
    })!;
    const source = captureTeamTemplate(
      "竖排原型",
      moon.graph,
      moon.repeatRules,
      "fixture-vertical-repeat",
      {
        mode: "repeat",
        prototypeGroupId: prototype.id,
        direction: "vertical",
        gap: 12,
      },
      moon.presentation,
    );
    const capture = instantiateTeamTemplate(source, c.trialSample.value!).graph;
    const original = JSON.stringify(capture);
    vi.mocked(getLogicFlowInstance).mockReturnValue({
      ...ctx.lf,
      getGraphRawData: () => capture,
    } as any);
    c.openTrial();
    expect(c.startInTrial.value).toBe(true);
    expect(c.draftMemberLayout.value).toMatchObject({
      mode: "repeat",
      direction: "vertical",
      gap: 12,
    });
    const output = c.previewCapture(7);
    expect(output.error).toBe("");
    const memberNames = output.graph!.nodes.filter(
      (n) =>
        n.properties.templateBinding?.kind === "display" &&
        n.properties.templateBinding.field === "name",
    );
    expect(memberNames).toHaveLength(7);
    expect(memberNames[6].properties.text?.content).toBe("鬼吞");
    expect(memberNames[6].y!).toBeGreaterThan(memberNames[5].y!);
    expect(JSON.stringify(capture)).toBe(original);
    c.saveCapture();
    expect(c.managedTemplate.value?.memberLayout).toMatchObject({
      mode: "repeat",
      direction: "vertical",
    });
    expect(JSON.stringify(c.managedTemplate.value)).not.toContain(
      "templateRepeat",
    );
  });

  it("tries a stored template from the library without touching the active canvas or replacing its original", () => {
    const context = setup();
    const controller = useTeamTemplates(context.options);
    controller.openManager();
    controller.managerId.value = "builtin-ink";
    const source = controller.managedTemplate.value!;
    controller.openManagedTrial();
    expect(controller.managerVisible.value).toBe(false);
    expect(controller.startInTrial.value).toBe(true);
    expect(controller.overwriteId.value).toBe("");
    controller.draftGraph.value.nodes[0].x = 777;
    controller.captureVisible.value = false;
    expect(controller.managerVisible.value).toBe(true);
    expect(source.graph.nodes[0].x).not.toBe(777);
    controller.openManagedTrial();
    controller.draftName.value = "云岫副本";
    controller.saveCapture();
    expect(controller.managedTemplate.value?.name).toBe("云岫副本");
    expect(controller.managedTemplate.value?.id).not.toBe(source.id);
    expect(controller.isDesignTab()).toBe(false);
    expect(context.options.filesStore.addGraphTab).not.toHaveBeenCalled();
    expect(controller.defaultId.value).toBe("builtin-moon");
    controller.openCapture();
    expect(controller.draftName.value).toBe("我的阵容");
    expect(controller.overwriteId.value).toBe("");
  });

  it("tries another template without overwriting the stored default and recognizes design tabs", () => {
    const ctx = setup();
    ctx.options.filesStore.addGraphTab.mockReturnValue("draft");
    const c = useTeamTemplates(ctx.options);
    c.openManager();
    c.managerId.value = "builtin-palace";
    c.useManaged();
    expect(c.managerVisible.value).toBe(false);
    expect(c.selectedId.value).toBe("builtin-palace");
    expect(c.defaultId.value).toBe("builtin-moon");
    expect(c.isDesignTab()).toBe(false);
    c.editManaged();
    ctx.options.filesStore.activeFileId = "draft";
    expect(c.isDesignTab()).toBe(true);
    expect(useTeamTemplates(setup().options).selectedId.value).toBe(
      "builtin-moon",
    );
  });

  it("keeps custom adaptive layout anchors when editing a copy and remaps them on generation", () => {
    const ctx = setup();
    ctx.options.filesStore.addGraphTab.mockReturnValue("draft");
    const brief = storeCustomBrief();
    const controller = useTeamTemplates(ctx.options);
    controller.managerId.value = brief.id;
    const stored = controller.managedTemplate.value!;
    controller.editManaged();
    const design = ctx.options.filesStore.addGraphTab.mock
      .calls[0][0] as typeof stored.graph;
    const findPart = (graph: typeof design, name: string) =>
      graph.nodes.find((node) => node.properties.meta?.name === name)!;
    expect(findPart(design, "说明底色").id).toBe(
      findPart(stored.graph, "说明底色").id,
    );
    expect(design).not.toBe(stored.graph);
    ctx.options.filesStore.activeFileId = "draft";
    vi.mocked(getLogicFlowInstance).mockReturnValue({
      ...ctx.lf,
      getGraphRawData: () => design,
    } as any);
    controller.openCapture();
    const ordinary = controller.previewCapture(7);
    expect(ordinary.error).toBe("");
    const speed = findPart(controller.draftGraph.value, "配速内容");
    const originalWidth = speed.properties.style.width;
    speed.properties.style.width = 58;
    const wrapped = controller.previewCapture(7);
    expect(wrapped.error).toBe("");
    expect(
      wrapped.graph?.nodes.every(
        (n) => !design.nodes.some((old) => old.id === n.id),
      ),
    ).toBe(true);
    expect(
      findPart(wrapped.graph!, "速览底纸").properties.style.height,
    ).toBeGreaterThan(
      findPart(ordinary.graph!, "速览底纸").properties.style.height,
    );
    expect(findPart(stored.graph, "配速内容").properties.style.width).toBe(
      originalWidth,
    );
  });
});
