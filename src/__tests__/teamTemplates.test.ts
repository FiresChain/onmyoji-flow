import { beforeEach, describe, expect, it } from "vitest";
import { createLegacyTemplates } from "./fixtures/legacyTemplates";
import {
  captureTeamTemplate,
  createMemberPrototype,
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
import {
  TEMPLATE_MEMBER_FIELDS,
  type TeamTemplateData,
} from "@/types/teamTemplate";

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
  const template = createLegacyTemplates()[0];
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

  it("provides the reference-guide card with slot data and no QR placeholder", () => {
    const template = createLegacyTemplates()[3];
    expect(template.id).toBe("builtin-guide-card");
    expect(template.name).toBe("参考图 · 攻略卡片");
    expect(template.repeatRules).toHaveLength(0);
    expect(
      template.graph.nodes.filter(
        (node) => node.properties.templateBinding?.kind === "member",
      ),
    ).toHaveLength(6);
    const fields = template.graph.nodes.flatMap(({ properties }) =>
      properties.templateBinding?.kind === "memberText"
        ? [properties.templateBinding]
        : [],
    );
    for (let slot = 0; slot < 6; slot++) {
      expect(template.graph.nodes).toContainEqual(
        expect.objectContaining({
          properties: expect.objectContaining({
            templateBinding: { kind: "asset", slot, role: "main", index: 0 },
          }),
        }),
      );
      expect(
        fields
          .filter((b) => b.slot === slot)
          .map((b) => b.field)
          .sort(),
      ).toEqual(
        TEMPLATE_MEMBER_FIELDS.filter(
          (field) => (slot === 0) === (field === "skills"),
        ).sort(),
      );
    }
    expect(template.graph.nodes.some((node) => node.id.includes("qr"))).toBe(
      false,
    );
    expect(() => validateTeamTemplate(template)).not.toThrow();
  });

  it("builds validation groups for an ungrouped custom drawing and includes appended resources", () => {
    const template = createLegacyTemplates()[1];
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
      const template = createLegacyTemplates()[index];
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

  it("removes an unbound constraint from the generated document even when hidden", () => {
    const template = createLegacyTemplates()[3];
    const node = template.graph.nodes.find(({ properties }) => {
      const binding = properties.templateBinding;
      return binding?.kind === "memberText" && binding.field === "ranges";
    })!;
    node.properties.text = { content: "暴击 100–221%", rich: false };
    node.properties.templateBinding = { kind: "hidden" };
    const { graph } = instantiateTeamTemplate(template, data());
    expect(JSON.stringify(graph)).not.toContain("暴击 100–221%");
    expect(node.properties.text.content).toBe("暴击 100–221%");
  });

  it("hides an unbound resource and clears its old asset data", () => {
    const template = createLegacyTemplates()[1];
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
    const template = createLegacyTemplates()[0];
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

  it("hydrates a member field without carrying example text or default text into missing slots", () => {
    const template = createLegacyTemplates()[0];
    const sourceNode = cloneTemplateValue(
      template.graph.nodes.find((node) => node.id === "title")!,
    );
    sourceNode.id = "member-field";
    sourceNode.properties.templateBinding = {
      kind: "memberText",
      slot: 2,
      field: "mainStats",
    };
    sourceNode.properties.text = {
      rich: true,
      content: "<p><strong>模板样例</strong></p>",
    };
    delete (sourceNode.properties as { width?: number }).width;
    delete (sourceNode.properties as { height?: number }).height;
    template.graph.nodes.push(sourceNode);

    const findMemberField = (nodes: typeof template.graph.nodes) =>
      nodes.find(
        (node) => node.properties.templateBinding?.kind === "memberText",
      )!;
    expect(
      findMemberField(
        captureTeamTemplate("原始设计", template.graph).graph.nodes,
      ).properties,
    ).toMatchObject({
      width: sourceNode.properties.style.width,
      height: sourceNode.properties.style.height,
    });
    const first = data();
    const { graph } = instantiateTeamTemplate(template, first);
    const blank = findMemberField(graph.nodes);
    expect(blank.properties.meta?.visible).toBe(false);
    expect(blank.properties.text?.content).toBe(
      "<p><strong>\u200b</strong></p>",
    );

    const saved = captureTeamTemplate("重复使用", graph);
    const updated = data();
    updated.members[2].fields = { mainStats: "攻击加成 <示例>" };
    const populated = findMemberField(
      instantiateTeamTemplate(saved, updated).graph.nodes,
    );
    expect(populated.properties).toMatchObject({
      text: {
        content: "<p><strong>攻击加成 &lt;示例&gt;</strong></p>",
        rich: true,
      },
      meta: { visible: true },
      style: sourceNode.properties.style,
      width: sourceNode.properties.style.width,
      height: sourceNode.properties.style.height,
    });
    expect([
      populated.x,
      populated.y,
      populated.width,
      populated.height,
    ]).toEqual([
      sourceNode.x,
      sourceNode.y,
      sourceNode.properties.style.width,
      sourceNode.properties.style.height,
    ]);

    updated.members[2].occupied = false;
    const emptySlot = findMemberField(
      instantiateTeamTemplate(saved, updated).graph.nodes,
    );
    expect(emptySlot.properties.meta?.visible).toBe(false);
    expect(emptySlot.properties.text).toEqual(blank.properties.text);
  });

  it("keeps canvas decorations fixed and hides member-scoped decorations with an empty slot", () => {
    const template = createLegacyTemplates()[0];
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
    const template = createLegacyTemplates()[0];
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
    const source = createLegacyTemplates()[0];
    const prototype = source.graph.nodes.find(
      (node) => node.id === "member-2",
    )!;
    for (const slot of [1, 2]) {
      const note = cloneTemplateValue(
        source.graph.nodes.find((node) => node.id === "title")!,
      );
      note.id = `note-${slot}`;
      note.properties.templateBinding = {
        kind: "memberText",
        slot,
        field: "sets",
      };
      source.graph.nodes.push(note);
    }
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

    const memberData = data();
    memberData.members.forEach((member, slot) => {
      member.fields = { sets: `套装 ${slot}` };
    });
    const { graph } = instantiateTeamTemplate(template, memberData);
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
    const notes = graph.nodes.filter(
      (node) => node.properties.templateBinding?.kind === "memberText",
    );
    expect(notes.map((note) => note.properties.templateBinding)).toEqual(
      [1, 2, 3, 4, 5].map((slot) => ({
        kind: "memberText",
        slot,
        field: "sets",
      })),
    );
    expect(notes.map((note) => note.properties.text?.content)).toEqual([
      "套装 1",
      "套装 2",
      "\u200b",
      "套装 4",
      "套装 5",
    ]);
    expect(notes[1].x! - notes[0].x!).toBe(
      prototype.properties.style.width + 24,
    );
  });

  it("uses the decoded member count for a repeat template, including its secondary assets", () => {
    const classic = createLegacyTemplates()[0];
    const template = captureTeamTemplate(
      "重复布局",
      classic.graph,
      classic.repeatRules,
      "repeat",
      {
        mode: "repeat",
        prototypeGroupId: "member-1",
        direction: "vertical",
        gap: 16,
      },
    );
    const source = data();
    source.members.push({
      ...source.members[5],
      main: { ...source.members[5].main!, name: "末位" },
      yuhun: source.members[1].yuhun,
    });
    const seven = instantiateTeamTemplate(template, source).graph;
    const assets = seven.nodes.filter((n) => {
      const b = n.properties.templateBinding;
      return b?.kind === "asset" && b.slot === 6 && n.properties.meta?.visible;
    });
    expect(assets.map((n) => n.properties.selectedAsset?.name)).toEqual([
      "末位",
      "御魂 1-0",
      "御魂 1-1",
      "御魂 1-2",
      "御魂 1-3",
    ]);
    const six = instantiateTeamTemplate(template, data()).graph;
    expect(
      six.nodes.some((n) => {
        const b = n.properties.templateBinding;
        return b?.kind === "asset" && b.slot === 6;
      }),
    ).toBe(false);
  });

  it("fits the last member and its label within a copied horizontal design and rejects irregular layouts", () => {
    const template = createLegacyTemplates()[3];
    template.id = "my-design";
    const original = cloneTemplateValue(template);
    const source = data();
    source.members.push({
      ...source.members[5],
      main: { ...source.members[5].main!, name: "末位" },
      fields: { speed: "速度 160" },
    });
    const { graph } = instantiateTeamTemplate(template, source);
    const portrait = graph.nodes.find((n) => {
      const b = n.properties.templateBinding;
      return b?.kind === "asset" && b.slot === 6 && b.role === "main";
    })!;
    const label = graph.nodes.find(
      (n) => n.id === portrait.properties.assetName?.labelNodeId,
    )!;
    expect(label.properties.text?.content).toBe("末位");
    expect(label.x).toBe(portrait.x);
    expect(label.x! + label.properties.style.width / 2).toBeLessThan(1000);
    expect(
      graph.nodes.find((n) => n.properties.text?.content === "速度 160")?.x,
    ).toBe(portrait.x);
    expect(template).toEqual(original);
    template.graph.nodes.find((n) => n.id === "guide-member-2")!.y! += 200;
    expect(() => instantiateTeamTemplate(template, source)).toThrow(
      "第六个式神",
    );
  });

  it("captures a moved design, shares it, and reuses it without stale codes", () => {
    const template = createLegacyTemplates()[1];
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
    const template = createLegacyTemplates()[0];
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
    const template = createLegacyTemplates()[1];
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

  it.each([
    ["title", 0, "speed"],
    ["title", 1, "skills"],
    ["title", 7, "speed"],
    ["title", 1, "unknown"],
    ["main-1", 1, "sets"],
  ])(
    "rejects an incompatible member text binding on %s for slot %s / %s",
    (nodeId, slot, field) => {
      const template = createLegacyTemplates()[0];
      const node = template.graph.nodes.find(
        (candidate) => candidate.id === nodeId,
      )!;
      node.properties = {
        ...node.properties,
        templateBinding: { kind: "memberText", slot, field },
      } as typeof node.properties;
      expect(() => validateTeamTemplate(template)).toThrow("成员文本绑定无效");
    },
  );

  it("infers secondary bindings from groups and retains explicit bindings after nodes move", () => {
    const template = createLegacyTemplates()[0];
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
    const graph = createLegacyTemplates()[0].graph;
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
    ).toThrow("槽位");
    payload.fileList[0].graphRawData.nodes =
      payload.fileList[0].graphRawData.nodes.filter(
        (node) => node.id !== "main-5",
      );
    expect(() => adaptTeamCodeDocument(payload, "code")).toThrow();
  });

  it("assigns shikigamis to slots 1–6 even without an onmyoji and leaves excess resources for confirmation", () => {
    const graph = createLegacyTemplates()[0].graph;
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
    graph.nodes.push(extra, {
      ...cloneTemplateValue(extra),
      id: "seventh",
      y: 1000,
    });
    const inferred = inferTemplateBindings(graph);
    expect(
      inferred.nodes
        .slice(0, 6)
        .map((node) => (node.properties.templateBinding as any).slot),
    ).toEqual([1, 2, 3, 4, 5, 6]);
    expect(inferred.nodes[6].properties.templateBinding).toBeUndefined();
    expect(graph.nodes[0].properties.templateBinding).toBeUndefined();
  });

  it("reserves existing slots and repairs an invalid inferred slot without shifting other bindings", () => {
    const graph = createLegacyTemplates()[0].graph;
    const main = graph.nodes.find((node) => node.id === "main-2")!;
    main.properties.templateBinding = {
      kind: "asset",
      slot: 7,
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

  it("creates a prototype from a single manually bound portrait, its label and stats only", () => {
    const { graph } = createLegacyTemplates()[3];
    graph.nodes = graph.nodes.filter((n) =>
      [
        "guide-main-1",
        "guide-label-guide-main-1",
        "guide-sets-1",
        "guide-title",
      ].includes(n.id),
    );
    graph.nodes.forEach((n) => {
      if (n.properties.meta) delete n.properties.meta.groupId;
    });
    const group = createMemberPrototype(graph);
    expect(group.children?.sort()).toEqual([
      "guide-label-guide-main-1",
      "guide-main-1",
      "guide-sets-1",
    ]);
    expect(group.properties.style.height).toBeGreaterThan(190);
    const tpl = captureTeamTemplate("手绘式神", graph, [], "trial", {
      mode: "repeat",
      prototypeGroupId: group.id,
      direction: "horizontal",
      gap: 10,
    });
    const source = data();
    source.members.push(source.members[5]);
    const result = instantiateTeamTemplate(tpl, source);
    const mains = result.graph.nodes.filter(
      (n) => n.properties.templateBinding?.kind === "asset",
    );
    expect(mains).toHaveLength(6);
    expect(new Set(mains.map((n) => n.properties.meta?.groupId)).size).toBe(6);
    expect(mains[5].x! - mains[0].x!).toBe(
      (group.properties.style.width + 10) * 5,
    );
  });
  it("does not guess a prototype with two ungrouped portraits", () => {
    const { graph } = createLegacyTemplates()[3];
    graph.nodes = graph.nodes.filter((n) =>
      ["guide-main-1", "guide-main-2"].includes(n.id),
    );
    const before = cloneTemplateValue(graph);
    expect(() => createMemberPrototype(graph)).toThrow("多个式神");
    expect(graph).toEqual(before);
  });
  it("keeps a title-only template usable for a seven-slot roster", () => {
    const { graph } = createLegacyTemplates()[0];
    graph.nodes = graph.nodes.filter((n) => n.id === "title");
    const source = data();
    source.members.push(source.members[5]);
    const { graph: result } = instantiateTeamTemplate(
      captureTeamTemplate("标题", graph),
      source,
    );
    expect(result.nodes).toHaveLength(1);
    expect(result.nodes[0].properties.text?.content).toBe(source.teamName);
  });
});
