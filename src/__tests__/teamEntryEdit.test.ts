import ElementPlus from "element-plus";
import {
  DOMWrapper,
  enableAutoUnmount,
  flushPromises,
  mount,
} from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, reactive, ref } from "vue";
import FormationAssetPicker from "@/components/common/FormationAssetPicker.vue";
import TeamEntryConfig from "@/components/templates/TeamEntryConfig.vue";
import TeamEntryEditor from "@/components/templates/TeamEntryEditor.vue";
import type { DojoEntry } from "@/types/dojo";
import {
  applyTeamEntryDraft,
  createTeamEntryDraft,
  entryTarget,
  replaceTeamEntryMember,
  setTeamEntrySuits,
  teamEntryDraftError,
  teamEntrySuitGroups,
  type TeamEntrySource,
} from "@/utils/teamEntryEdit";
import { resolveTeamCodeFormation } from "@/utils/teamCodeProjection";

enableAutoUnmount(afterEach);
vi.mock("@/configs/assetCatalog", () => ({
  getAssetDataSource: (library: string) => {
    const items = {
      shikigami: [
        { id: "101", name: "雪女", rarity: "SR" },
        { id: "102", name: "三尾狐", rarity: "R" },
      ],
      onmyoji: [{ id: "11", name: "神乐" }],
      onmyojiSkill: [
        { id: "10:1008", onmyojiId: "10", skillId: "1008", name: "言灵·守" },
        { id: "10:1009", onmyojiId: "10", skillId: "1009", name: "言灵·星" },
        { id: "11:1103", onmyojiId: "11", skillId: "1103", name: "通灵·疾风" },
      ],
      yuhun: [
        { id: "300000", name: "散件", type: "attack" },
        { id: "300030", name: "破势", type: "攻击加成" },
        { id: "300086", name: "隐念", type: "攻击加成" },
        { id: "300090", name: "首领御魂", type: "PVE" },
      ],
    };
    return (items[library as keyof typeof items] ?? []).map((item) => ({
      ...item,
      library,
      avatar: `/assets/${library}/${item.id}.png`,
    }));
  },
}));

function makeEntry(): DojoEntry {
  const source: TeamEntrySource = {
    slotCount: 7,
    teamName: "原始标题",
    formation: {
      version: 1,
      teamDescription: "原始说明\u0016",
      members: Array.from({ length: 7 }, (_, index) => ({
        index,
        kind: index ? "shikigami" : "onmyoji",
        occupied: index <= 2,
        id: index === 0 ? 10 : index <= 2 ? 101 : null,
        skills: [],
        yuhunSetGroups: index === 1 ? [[30, 48]] : [],
        twoPieceEffectIds: [],
      })),
    },
    entities: [1, 2].map((index) => ({
      index,
      kind: "shikigami",
      occupied: true,
      shikigamiId: 101,
      yuhunConfigEnabled: true,
    })),
    editableTargets: [1, 2].map((entityIndex) => ({
      entityIndex,
      shikigamiId: 101,
      yuhunConfigEnabled: true,
      metricId: entityIndex,
      targetScore: null,
      highestStat: null,
      ...(entityIndex === 1
        ? {
            suitRequirements: [{ suitId: 300030, count: 4, name: "破势" }],
          }
        : {}),
    })),
  };
  return {
    id: "row",
    title: "雪女阵容",
    role: "battle",
    source,
    qrModules: 41,
  };
}

describe("工作区阵容编辑", () => {
  const render = async (entry: DojoEntry, includeConfig = false) => {
    const wrapper = mount(TeamEntryEditor, {
      props: { entry },
      attachTo: document.body,
      global: {
        plugins: [ElementPlus],
        stubs: {
          FormationAssetPicker: true,
          TeamEntryConfig: !includeConfig,
          ElSelect: { template: "<input />" },
        },
      },
    });
    await flushPromises();
    const browser = new DOMWrapper(document.body);
    const dialog = browser.get('[role="dialog"]');
    const apply = () =>
      dialog
        .findAll("button")
        .find((button) => button.text() === "应用到画布")!
        .trigger("click");
    const picker = () => wrapper.getComponent(FormationAssetPicker);
    const choose = async (id: string) => {
      const component = picker();
      const item = component.props("items")?.find((item) => item.id === id);
      expect(item).toBeDefined();
      component.vm.$emit("select", item!);
      component.vm.$emit("close");
      await nextTick();
    };
    return { wrapper, dialog, apply, picker, choose };
  };

  it("仅替换指定槽位，同名式神与该位置的其他原始内容保持独立", () => {
    const entry = makeEntry();
    const draft = createTeamEntryDraft(entry);
    replaceTeamEntryMember(draft.source, 1, 102);

    const applied = applyTeamEntryDraft(entry, draft);
    expect(applied).toMatchObject({ id: entry.id, edited: true });
    expect(
      resolveTeamCodeFormation(applied.source).members.map(
        ({ main }) => main?.name,
      ),
    ).toEqual([
      "阴阳师#10",
      "三尾狐",
      "雪女",
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(entryTarget(draft.source, 1)).toMatchObject({
      shikigamiId: 102,
      metricId: 0,
    });
    expect(entryTarget(draft.source, 2)).toMatchObject({
      shikigamiId: 101,
      metricId: 2,
    });
    expect(draft.source.formation.members[1].yuhunSetGroups).toEqual([]);
    expect((entry.source as TeamEntrySource).formation.members[1].id).toBe(101);
  });

  it("更新套装和两件套效果，保留任选套装与真实的槽位关系", () => {
    const entry = makeEntry();
    const { source } = createTeamEntryDraft(entry);
    const groups = teamEntrySuitGroups(source, 1);
    expect(groups).toEqual([{ ids: [300030, 300048], count: 4 }]);
    setTeamEntrySuits(
      source,
      1,
      [...groups, { ids: [300086], count: 2 }],
      [1],
      new Map([[300086, "隐念"]]),
    );
    expect(source.formation.members[1]).toMatchObject({
      yuhunSetGroups: [[30, 48], [300086]],
      twoPieceEffectIds: [1],
    });
    expect(entryTarget(source, 1)?.suitRequirements).toEqual([
      { suitId: 300030, count: 4, name: "破势" },
      { suitId: 300086, count: 2, name: "隐念" },
      { effectId: 1, count: 2, name: "暴击" },
    ]);
    replaceTeamEntryMember(source, 1, null);
    expect(source.formation.members).toHaveLength(7);
    expect(source.formation.members[1]).toMatchObject({
      index: 1,
      occupied: false,
      id: null,
    });
    expect(entryTarget(source, 1)).toBeUndefined();
  });

  it("拦截不完整和倒置的范围", () => {
    const entry = makeEntry();
    const draft = createTeamEntryDraft(entry);
    const range = {
      stat: "speed",
      min: 150,
      max: "" as number | "",
      percentage: false,
    };
    entryTarget(draft.source, 1)!.ranges = [range];
    expect(teamEntryDraftError(entry, draft)).toContain("1号位");
    range.max = 149;
    expect(teamEntryDraftError(entry, draft)).toContain("下限不得大于上限");
    range.max = 150;
    expect(teamEntryDraftError(entry, draft)).toBe("");
  });

  it("常规阵容只改显示标题仍沿用原码数据", async () => {
    const entry = makeEntry();
    const { wrapper, dialog, apply } = await render(entry);
    expect(dialog.get('[data-slot="1"]').attributes("aria-pressed")).toBe(
      "true",
    );
    await dialog.get('[data-slot="team"]').trigger("click");
    await dialog.get('input[aria-label="阵容标题"]').setValue("新标题");
    await apply();
    const [[saved]] = wrapper.emitted<[DojoEntry]>("apply")!;
    expect(saved).toMatchObject({
      title: "新标题",
      qrModules: 41,
    });
    expect(saved.edited).toBeUndefined();
    expect(saved.source).toEqual(entry.source);
  });

  it("切换指定式神后即时更新头像，并应用新的阵容数据", async () => {
    const entry = makeEntry();
    const { wrapper, dialog, apply, picker, choose } = await render(entry);
    await dialog.get('button[aria-label="1号位：更换式神"]').trigger("click");
    expect(picker().props()).toMatchObject({
      library: "shikigami",
      items: expect.arrayContaining([
        expect.objectContaining({ id: "102", rarity: "R" }),
      ]),
      current: { name: "雪女" },
    });
    await choose("102");
    expect(dialog.get('[data-slot="1"] strong').text()).toBe("三尾狐");
    expect(dialog.get('[data-slot="1"] img').attributes("src")).toContain(
      "102.png",
    );
    expect(dialog.get('[role="status"]').text()).toContain(
      "画布会隐藏原码二维码",
    );
    await apply();
    const [[saved]] = wrapper.emitted<[DojoEntry]>("apply")!;
    expect(saved.edited).toBe(true);
    expect(resolveTeamCodeFormation(saved.source).members[1].main?.name).toBe(
      "三尾狐",
    );
    expect(resolveTeamCodeFormation(entry.source).members[1].main?.name).toBe(
      "雪女",
    );
  });

  it("只允许选择当前阴阳师的技能，并保留原有等级和未知技能", async () => {
    const entry = makeEntry();
    const member = (entry.source as TeamEntrySource).formation.members[0];
    member.skills = [
      { id: 8, level: 3 },
      { id: 1099, level: 2 },
    ];
    const { wrapper, dialog, apply, picker, choose } = await render(entry);

    await dialog.get('[data-slot="0"]').trigger("click");
    expect(dialog.text()).toContain("阴阳师#10");
    expect(
      dialog.get('input[aria-label="技能 #1099等级"]').element,
    ).toBeTruthy();
    const add = () =>
      dialog
        .get(
          '[role="group"][aria-label="阴阳师技能"] button[aria-haspopup="dialog"]',
        )
        .trigger("click");
    await add();
    expect(picker().props("library")).toBe("onmyojiSkill");
    expect(
      picker()
        .props("items")
        ?.map(({ id }) => id),
    ).toEqual(["10:1009"]);
    await choose("10:1009");
    await apply();
    const [[saved]] = wrapper.emitted<[DojoEntry]>("apply")!;
    expect(
      (saved.source as TeamEntrySource).formation.members[0].skills,
    ).toEqual([
      { id: 8, level: 3 },
      { id: 1099, level: 2 },
      { id: 1009, level: 0 },
    ]);

    await dialog.get('button[aria-label="移除技能 #1099"]').trigger("click");
    expect(dialog.find('input[aria-label="技能 #1099等级"]').exists()).toBe(
      false,
    );
    await dialog
      .get('button[aria-label="阴阳师：更换阴阳师"]')
      .trigger("click");
    expect(picker().props("library")).toBe("onmyoji");
    await choose("11");
    expect(dialog.get('[data-slot="0"] strong').text()).toBe("神乐");
    expect(dialog.find('input[aria-label="言灵·守等级"]').exists()).toBe(false);
    await add();
    expect(
      picker()
        .props("items")
        ?.map(({ id }) => id),
    ).toEqual(["11:1103"]);
  });

  it("保留御魂任选和未知套装，只提供可加入该套装栏的图标", async () => {
    const { wrapper, dialog, apply, picker, choose } = await render(
      makeEntry(),
      true,
    );
    const four = dialog.get('[aria-label="四件套（多选为任选）"]');
    const two = dialog.get('[aria-label="两件套（多选为任选）"]');
    const add = (group: Pick<DOMWrapper<Element>, "get">) =>
      group.get('button[aria-haspopup="dialog"]').trigger("click");

    expect(four.text()).toContain("御魂 #300048");
    await dialog.get('select[aria-label="计算指标"]').setValue("7");
    const main = dialog.get('[aria-label="2 号位主属性"]');
    for (const name of ["生命加成", "速度"]) {
      await main
        .findAll("button")
        .find((button) => button.text() === name)!
        .trigger("click");
    }
    await add(four);
    expect(picker().props("library")).toBe("yuhun");
    expect(
      picker()
        .props("items")
        ?.map(({ id }) => id),
    ).toEqual(["300086"]);
    await choose("300086");
    expect(four.text()).toContain("隐念");
    await four.get('button[aria-label="移除御魂 #300048"]').trigger("click");

    await add(two);
    expect(
      picker()
        .props("items")
        ?.map(({ id }) => id),
    ).toContain("300090");
    await choose("300090");
    await apply();
    const [[saved]] = wrapper.emitted<[DojoEntry]>("apply")!;
    expect(
      (saved.source as TeamEntrySource).formation.members[1].yuhunSetGroups,
    ).toEqual([[30, 300086], [300090]]);
    expect(
      (saved.source as TeamEntrySource).editableTargets?.[0],
    ).toMatchObject({ metricId: 7, mainStats: { 2: ["hpPercent", "speed"] } });
  });

  it("将两件套属性与范围浮层留在原生道馆弹窗中", async () => {
    const host = document.createElement("dialog");
    host.setAttribute("open", "");
    const source = reactive(createTeamEntryDraft(makeEntry()).source);
    document.body.append(host);
    const wrapper = mount(TeamEntryConfig, {
      props: { source, slot: 2 },
      attachTo: host,
      global: {
        plugins: [ElementPlus],
        provide: { formationDialog: ref(host) },
      },
    });
    try {
      const inside = new DOMWrapper(host);
      const four = inside.get('[aria-label="四件套（多选为任选）"]');
      expect(four.text()).toContain("散件");
      expect(four.get("img").attributes("src")).toContain("300000.png");
      const two = inside.get('[aria-label="两件套（多选为任选）"]');
      expect(two.find("img").exists()).toBe(false);
      await wrapper.get('input[aria-label="两件套属性"]').trigger("click");
      const attack = await vi.waitFor(() => {
        const list = inside.get('[role="listbox"]');
        expect(list.findAll("img")).toHaveLength(7);
        return list.findAll('[role="option"]').find((option) => {
          return option.text() === "攻击加成";
        })!;
      });
      await attack.trigger("click");
      expect(source.formation.members[2].twoPieceEffectIds).toEqual([0]);
      expect(source.formation.members[2].yuhunSetGroups).toEqual([]);
      expect(entryTarget(source, 2)?.suitRequirements).toEqual([
        { count: 2, effectId: 0, name: "攻击加成" },
      ]);
      const rangeButton = wrapper
        .findAll("button")
        .find((button) => button.text() === "添加属性范围")!;
      await rangeButton.trigger("click");
      const menuItem = await vi.waitFor(() => {
        expect(rangeButton.attributes("aria-expanded")).toBe("true");
        return inside.get(".el-dropdown-menu__item");
      });
      const esc = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      });
      expect(menuItem.element.dispatchEvent(esc)).toBe(false);
      expect(host.open).toBe(true);
    } finally {
      wrapper.unmount();
      host.remove();
    }
  });
});
