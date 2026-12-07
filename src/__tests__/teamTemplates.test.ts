import { beforeEach, describe, expect, it } from "vitest";
import { createBuiltinTeamTemplates } from "@/configs/teamTemplates";
import {
  captureTeamTemplate,
  cloneTemplateValue,
  inferTemplateBindings,
  inferTemplateElementScopes,
  instantiateTeamTemplate,
  ensureTemplateValidationGroups,
  validateTemplateGraph,
  parseTemplateBundle,
  validateTeamTemplate,
} from "@/utils/teamTemplate";
import { adaptTeamCodeDocument } from "@/utils/teamTemplateImport";
import {
  createTeamTemplateBundle,
  mergeTeamTemplateImport,
  readTeamTemplateLibrary,
  TEAM_TEMPLATE_STORAGE_KEY,
  writeTeamTemplateLibrary,
} from "@/utils/teamTemplateStorage";
import type { TeamTemplateData } from "@/types/teamTemplate";

const data = (): TeamTemplateData => ({
  teamName: "新的阵容 <标题>",
  teamDescription: "新的说明 & 更多内容",
  teamCode: "#TA#NEW",
  members: Array.from({ length: 6 }, (_, slot) => ({
    occupied: slot !== 3,
    main: {
      assetId: slot === 0 ? "onmyoji:10" : "shikigami:201",
      library: slot === 0 ? "onmyoji" : "shikigami",
      name: slot === 0 ? "晴明" : `重复式神 ${slot}`,
      avatar: "/new.png",
    },
    yuhun: slot
      ? Array.from({ length: slot === 1 ? 4 : 1 }, (_, index) => ({
          assetId: `suit-${slot}-${index}`,
          library: "yuhun" as const,
          name: `御魂 ${slot}-${index}`,
          avatar: "",
        }))
      : [],
    skill: slot
      ? []
      : [
          {
            assetId: "skill-1",
            library: "onmyojiSkill",
            name: "新技能",
            avatar: "",
          },
        ],
  })),
});

const apiPayload = () => {
  const template = createBuiltinTeamTemplates()[0];
  // Legacy API orders each main resource immediately before its secondaries.
  const nodes = template.graph.nodes.filter(
    (node) => node.type !== "dynamic-group",
  );
  nodes.forEach((node) => {
    delete node.properties.templateBinding;
    delete node.properties.meta?.groupId;
  });
  return {
    slotCount: 6,
    entities: data().members.map((member, index) => ({
      index,
      kind: index ? "shikigami" : "onmyoji",
      occupied: member.occupied,
    })),
    schemaVersion: "1.0.0",
    activeFileId: "f",
    activeFile: "测试",
    fileList: [
      {
        id: "f",
        name: "测试",
        label: "测试",
        visible: true,
        type: "FLOW",
        graphRawData: { nodes, edges: [] },
        transform: { SCALE_X: 1, SCALE_Y: 1, TRANSLATE_X: 0, TRANSLATE_Y: 0 },
      },
    ],
  };
};

describe("team templates", () => {
  beforeEach(() => localStorage.removeItem(TEAM_TEMPLATE_STORAGE_KEY));

  it("provides the reference-guide card preset with six slot bindings and a fixed qr panel", () => {
    const template = createBuiltinTeamTemplates()[3];
    expect(template.id).toBe("builtin-guide-card");
    expect(template.name).toBe("参考图 · 攻略卡片");
    expect(template.repeatRules).toHaveLength(6);
    expect(
      template.graph.nodes.filter(
        (node) => node.properties.templateBinding?.kind === "member",
      ),
    ).toHaveLength(6);
    expect(
      template.graph.nodes.find((node) => node.id === "guide-qr-frame")
        ?.properties.templateBinding,
    ).toEqual({ kind: "fixed" });
    expect(
      template.graph.nodes.find((node) => node.id === "guide-qr")?.properties
        .vector?.kind,
    ).toBe("svg");
  });

  it("builds validation groups for an ungrouped custom drawing and includes appended resources", () => {
    const template = createBuiltinTeamTemplates()[1];
    template.graph.nodes = template.graph.nodes.filter(
      (node) => node.type !== "dynamic-group",
    );
    template.graph.nodes.forEach((node) => {
      if (node.properties.meta) delete node.properties.meta.groupId;
    });
    const { graph } = instantiateTeamTemplate(template, data());
    ensureTemplateValidationGroups(graph);
    expect(() => validateTemplateGraph(graph)).not.toThrow();
    const members = graph.nodes.filter(
      (node) => node.properties.templateBinding?.kind === "member",
    );
    expect(members).toHaveLength(6);
    const first = members.find(
      (node) => (node.properties.templateBinding as any).slot === 1,
    )!;
    const extra = graph.nodes.find((node) => {
      const b = node.properties.templateBinding;
      return (
        b?.kind === "asset" &&
        b.slot === 1 &&
        b.role === "yuhun" &&
        b.index === 3
      );
    })!;
    expect(first.children).toContain(extra.id);
    expect(first.x! + first.properties.style.width / 2).toBeGreaterThan(
      extra.x! + extra.properties.style.width / 2,
    );
    expect(
      members.find(
        (node) => (node.properties.templateBinding as any).slot === 0,
      )?.properties.groupMeta?.ruleEnabled,
    ).toBe(false);
  });

  it.each([0, 1, 2])(
    "instantiates preset %s by slot, preserving design and remapping every relationship",
    (index) => {
      const template = createBuiltinTeamTemplates()[index];
      const original = cloneTemplateValue(template);
      const source = data();
      const { graph } = instantiateTeamTemplate(template, source);
      expect(template).toEqual(original);
      const ids = new Set(graph.nodes.map((node) => node.id));
      expect(
        graph.nodes.every(
          (node) => !original.graph.nodes.some((old) => old.id === node.id),
        ),
      ).toBe(true);
      const main = graph.nodes.find(
        (node) =>
          node.properties.templateBinding?.kind === "asset" &&
          node.properties.templateBinding.slot === 2 &&
          node.properties.templateBinding.role === "main",
      )!;
      const old = template.graph.nodes.find((node) => node.id === "main-2")!;
      expect(main.properties.selectedAsset?.name).toBe("重复式神 2");
      expect([main.x, main.y, main.properties.style]).toEqual([
        old.x,
        old.y,
        old.properties.style,
      ]);
      const extra = graph.nodes.filter((node) => {
        const b = node.properties.templateBinding;
        return b?.kind === "asset" && b.slot === 1 && b.role === "yuhun";
      });
      expect(extra).toHaveLength(4);
      for (const node of graph.nodes) {
        for (const child of node.children || [])
          expect(ids.has(child)).toBe(true);
        const b = node.properties.templateBinding;
        if (b?.kind === "asset" && b.slot === 3) {
          expect(node.properties.meta?.visible).toBe(false);
          expect(node.properties.selectedAsset).toBeNull();
        }
        if (b?.kind === "assetName") {
          expect(ids.has(b.ownerId)).toBe(true);
          const owner = graph.nodes.find((item) => item.id === b.ownerId)!;
          expect(owner.properties.assetName?.labelNodeId).toBe(node.id);
          expect(node.properties.text?.content).toBe(
            owner.properties.selectedAsset?.name || "",
          );
        }
      }
    },
  );

  it("hides an unbound resource and clears its old asset data", () => {
    const template = createBuiltinTeamTemplates()[1];
    const unbound = template.graph.nodes.find((node) => node.id === "main-1")!;
    unbound.properties.templateBinding = { kind: "hidden" };
    unbound.properties.meta = {
      ...unbound.properties.meta,
      name: "unbound-resource",
    };
    template.graph.nodes.find(
      (node) => node.properties.meta?.assetNameOwnerId === unbound.id,
    )!.properties.templateBinding = { kind: "hidden" };

    expect(
      inferTemplateBindings(template.graph).nodes.find(
        (node) => node.id === unbound.id,
      )?.properties.templateBinding,
    ).toEqual({ kind: "hidden" });

    const { graph } = instantiateTeamTemplate(template, data());
    const result = graph.nodes.find(
      (node) => node.properties.meta?.name === "unbound-resource",
    )!;

    expect(result.properties.meta?.visible).toBe(false);
    expect(result.properties.selectedAsset).toBeNull();
    const label = graph.nodes.find(
      (node) => node.properties.meta?.assetNameOwnerId === result.id,
    )!;
    expect(label.properties.meta?.visible).toBe(false);
    expect(label.properties.text?.content).not.toContain("式神");
  });

  it("replaces rich text safely, hides absent descriptions, and preserves fixed annotations", () => {
    const template = createBuiltinTeamTemplates()[0];
    const title = template.graph.nodes.find((node) => node.id === "title")!;
    title.properties.text = {
      rich: true,
      content: '<p style="font-size:32px"><strong>旧标题</strong></p>',
    };
    const decoration = cloneTemplateValue(title);
    decoration.id = "fixed";
    decoration.properties.templateBinding = { kind: "fixed" };
    template.graph.nodes.push(decoration);
    const source = data();
    source.teamDescription = "";
    const { graph } = instantiateTeamTemplate(template, source);
    const resultTitle = graph.nodes.find(
      (node) =>
        node.properties.templateBinding?.kind === "text" &&
        node.properties.templateBinding.field === "teamName",
    )!;
    expect(resultTitle.properties.text?.content).toBe(
      '<p style="font-size:32px"><strong>新的阵容 &lt;标题&gt;</strong></p>',
    );
    expect(
      graph.nodes.find(
        (node) =>
          node.properties.templateBinding?.kind === "text" &&
          node.properties.templateBinding.field === "teamDescription",
      )?.properties.meta?.visible,
    ).toBe(false);
    expect(
      graph.nodes.find(
        (node) => node.properties.templateBinding?.kind === "fixed",
      )?.properties.text,
    ).toEqual(decoration.properties.text);
  });

  it("keeps canvas decorations fixed and hides member-scoped decorations with an empty slot", () => {
    const template = createBuiltinTeamTemplates()[0];
    const title = template.graph.nodes.find((node) => node.id === "title")!;
    const memberDecoration = cloneTemplateValue(title);
    memberDecoration.id = "member-decoration";
    memberDecoration.properties.templateBinding = { kind: "fixed" };
    memberDecoration.properties.templateScope = { kind: "member", slot: 3 };
    const canvasDecoration = cloneTemplateValue(title);
    canvasDecoration.id = "canvas-decoration";
    canvasDecoration.properties.templateBinding = { kind: "fixed" };
    delete canvasDecoration.properties.templateScope;
    template.graph.nodes.push(memberDecoration, canvasDecoration);

    const { graph } = instantiateTeamTemplate(template, data());
    const scoped = graph.nodes.find(
      (node) => node.properties.templateScope?.kind === "member",
    );
    expect(scoped?.properties.meta?.visible).toBe(false);
    const canvas = graph.nodes.find(
      (node) =>
        node.properties.templateBinding?.kind === "fixed" &&
        !node.properties.templateScope,
    );
    expect(canvas?.properties.meta?.visible).not.toBe(false);
  });

  it("repeats a resource-scoped decoration with appended yuhun nodes", () => {
    const template = createBuiltinTeamTemplates()[0];
    const prototype = template.graph.nodes.find(
      (node) => node.id === "secondary-1-1",
    )!;
    const decoration = cloneTemplateValue(
      template.graph.nodes.find((node) => node.id === "title")!,
    );
    decoration.id = "yuhun-decoration";
    decoration.x = prototype.x!;
    decoration.y = prototype.y! + 44;
    decoration.properties.templateBinding = { kind: "fixed" };
    decoration.properties.templateScope = {
      kind: "resource",
      slot: 1,
      role: "yuhun",
      index: 1,
    };
    template.graph.nodes.push(decoration);

    const { graph } = instantiateTeamTemplate(template, data());
    const copies = graph.nodes.filter((node) => {
      const scope = node.properties.templateScope;
      return (
        node.properties.templateBinding?.kind === "fixed" &&
        scope?.kind === "resource" &&
        scope.slot === 1 &&
        scope.role === "yuhun"
      );
    });
    expect(
      copies
        .map((node) => {
          const scope = node.properties.templateScope;
          return scope?.kind === "resource" ? scope.index : -1;
        })
        .sort(),
    ).toEqual([1, 2, 3]);
  });

  it("stores one shikigami prototype and materializes it across five member slots", () => {
    const source = createBuiltinTeamTemplates()[0];
    const prototype = source.graph.nodes.find(
      (node) => node.id === "member-1",
    )!;
    const template = captureTeamTemplate(
      "横向重复式神",
      source.graph,
      source.repeatRules,
      "member-repeat",
      {
        mode: "repeat",
        prototypeGroupId: prototype.id,
        direction: "horizontal",
        gap: 24,
      },
    );
    expect(
      template.graph.nodes.filter(
        (node) => node.properties.templateBinding?.kind === "member",
      ),
    ).toHaveLength(2);
    expect(template.repeatRules.map((rule) => rule.slot).sort()).toEqual([
      0, 1,
    ]);

    const { graph } = instantiateTeamTemplate(template, data());
    const mains = graph.nodes
      .filter((node) => {
        const binding = node.properties.templateBinding;
        return binding?.kind === "asset" && binding.role === "main";
      })
      .sort(
        (left, right) =>
          (left.properties.templateBinding as any).slot -
          (right.properties.templateBinding as any).slot,
      );
    expect(mains).toHaveLength(6);
    expect(mains[2].x! - mains[1].x!).toBe(
      prototype.properties.style.width + 24,
    );
  });

  it("captures a moved design, shares it, and reuses it without stale codes", () => {
    const template = createBuiltinTeamTemplates()[1];
    const team = template.graph.nodes.find((node) => node.id === "team")!;
    (team.properties.groupMeta as any).teamCode = {
      enabled: true,
      shortCode: "old",
      longCode: "#TA#OLD",
      preferred: "short",
      label: "复制",
    };
    template.graph.nodes[0].x = 999;
    const captured = captureTeamTemplate(
      "我的模板",
      template.graph,
      template.repeatRules,
    );
    const exported = JSON.parse(
      JSON.stringify(createTeamTemplateBundle([captured])),
    );
    expect(JSON.stringify(exported)).not.toContain("#TA#OLD");
    const imported = parseTemplateBundle(exported)[0];
    const { graph } = instantiateTeamTemplate(imported, data());
    expect(graph.nodes[0].x).toBe(999);
    const code = (
      graph.nodes.find(
        (node) => node.properties.templateBinding?.kind === "team",
      )?.properties.groupMeta as any
    ).teamCode;
    expect(code).toMatchObject({
      shortCode: "",
      longCode: "#TA#NEW",
      preferred: "long",
    });
  });

  it("keeps existing templates on collision and rejects a partially corrupt bundle atomically", () => {
    const template = createBuiltinTeamTemplates()[0];
    template.id = "custom";
    const initial = { templates: [template], defaultId: "custom" };
    writeTeamTemplateLibrary(initial);
    const merged = mergeTeamTemplateImport(
      initial,
      createTeamTemplateBundle([template]),
    );
    expect(merged.templates).toHaveLength(2);
    expect(merged.templates[1].id).not.toBe("custom");
    const corrupt = cloneTemplateValue(template);
    corrupt.graph.edges.push({
      id: "bad",
      sourceNodeId: "missing",
      targetNodeId: "title",
    });
    expect(() =>
      mergeTeamTemplateImport(initial, {
        kind: "onmyoji-flow-team-template-bundle",
        version: 1,
        templates: [template, corrupt],
      }),
    ).toThrow();
    expect(readTeamTemplateLibrary()).toEqual(initial);
  });

  it("rejects duplicate bindings, dangling labels, unsupported versions and cyclic groups", () => {
    const template = createBuiltinTeamTemplates()[1];
    const duplicate = cloneTemplateValue(template);
    duplicate.graph.nodes.find(
      (node) => node.id === "main-2",
    )!.properties.templateBinding = {
      kind: "asset",
      slot: 1,
      role: "main",
      index: 0,
    };
    expect(() => validateTeamTemplate(duplicate)).toThrow("重复");
    const cycle = cloneTemplateValue(template);
    cycle.graph.nodes
      .find((node) => node.id === "team")!
      .children!.push("team");
    expect(() => validateTeamTemplate(cycle)).toThrow("循环");
    const dangling = cloneTemplateValue(template);
    dangling.graph.nodes.find(
      (node) => node.id === "label-main-0",
    )!.properties.templateBinding = { kind: "assetName", ownerId: "absent" };
    expect(() => validateTeamTemplate(dangling)).toThrow("名称");
    expect(() => validateTeamTemplate({ ...template, version: 2 })).toThrow(
      "v1",
    );
  });

  it("infers secondary bindings from groups and retains explicit bindings after nodes move", () => {
    const template = createBuiltinTeamTemplates()[0];
    const main = template.graph.nodes.find((node) => node.id === "main-2")!;
    main.x = -999;
    const secondary = template.graph.nodes.find(
      (node) => node.id === "secondary-2-0",
    )!;
    delete secondary.properties.templateBinding;
    const inferred = inferTemplateBindings(template.graph);
    expect(
      inferred.nodes.find((node) => node.id === main.id)?.properties
        .templateBinding,
    ).toEqual({ kind: "asset", slot: 2, role: "main", index: 0 });
    expect(
      inferred.nodes.find((node) => node.id === secondary.id)?.properties
        .templateBinding,
    ).toEqual({ kind: "asset", slot: 2, role: "yuhun", index: 0 });
  });

  it("derives placement scope separately from dynamic content bindings", () => {
    const graph = createBuiltinTeamTemplates()[0].graph;
    const decoration = cloneTemplateValue(
      graph.nodes.find((node) => node.id === "title")!,
    );
    decoration.id = "canvas-decoration";
    decoration.properties.templateBinding = { kind: "fixed" };
    delete decoration.properties.templateScope;
    graph.nodes.push(decoration);
    const scoped = inferTemplateElementScopes(graph);
    expect(
      scoped.nodes.find((node) => node.id === "main-2")?.properties
        .templateScope,
    ).toEqual({ kind: "resource", slot: 2, role: "main", index: 0 });
    expect(
      scoped.nodes.find((node) => node.id === "canvas-decoration")?.properties
        .templateScope,
    ).toEqual({ kind: "canvas" });
  });

  it("annotates the decode projection and rejects missing seventh members before import", () => {
    const payload = apiPayload();
    const result = adaptTeamCodeDocument(payload, "#TA#CODE");
    expect(result.data.members).toHaveLength(6);
    expect(result.data.members[3].occupied).toBe(false);
    expect(result.root.fileList[0].graphRawData).not.toBe(
      payload.fileList[0].graphRawData,
    );
    expect(() =>
      adaptTeamCodeDocument({ ...payload, slotCount: 7 }, "code"),
    ).toThrow("七槽位");
    payload.fileList[0].graphRawData.nodes =
      payload.fileList[0].graphRawData.nodes.filter(
        (node) => node.id !== "main-5",
      );
    expect(() => adaptTeamCodeDocument(payload, "code")).toThrow();
  });

  it("assigns shikigamis to slots 1–5 even without an onmyoji and leaves excess resources for confirmation", () => {
    const graph = createBuiltinTeamTemplates()[0].graph;
    graph.nodes = graph.nodes.filter(
      (node) =>
        node.type === "assetSelector" &&
        node.properties.assetLibrary === "shikigami",
    );
    graph.nodes.forEach((node) => {
      delete node.properties.templateBinding;
      delete node.properties.meta?.groupId;
    });
    const extra = cloneTemplateValue(graph.nodes[0]);
    extra.id = "extra";
    extra.y = 999;
    graph.nodes.push(extra);
    const inferred = inferTemplateBindings(graph);
    expect(
      inferred.nodes
        .slice(0, 5)
        .map((node) => (node.properties.templateBinding as any).slot),
    ).toEqual([1, 2, 3, 4, 5]);
    expect(inferred.nodes[5].properties.templateBinding).toBeUndefined();
    expect(graph.nodes[0].properties.templateBinding).toBeUndefined();
  });

  it("reserves existing slots and repairs an invalid inferred slot without shifting other bindings", () => {
    const graph = createBuiltinTeamTemplates()[0].graph;
    const main = graph.nodes.find((node) => node.id === "main-2")!;
    main.properties.templateBinding = {
      kind: "asset",
      slot: 6,
      role: "main",
      index: 0,
    };
    main.x = -100;
    const inferred = inferTemplateBindings(graph);
    expect(
      inferred.nodes.find((node) => node.id === "main-2")?.properties
        .templateBinding,
    ).toEqual({ kind: "asset", slot: 2, role: "main", index: 0 });
    expect(
      inferred.nodes.find((node) => node.id === "main-1")?.properties
        .templateBinding,
    ).toEqual({ kind: "asset", slot: 1, role: "main", index: 0 });
  });
});
