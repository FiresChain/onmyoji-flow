import { mount } from "@vue/test-utils";
import { nextTick, ref, toRaw } from "vue";
import GuideEditorShell from "@/components/common/GuideEditorShell.vue";
import type { GuideConfigChoice } from "@/utils/buildChoices";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as catalog from "@/configs/assetCatalog";
import FormationAssetPicker from "@/components/common/FormationAssetPicker.vue";
import GuideDraftEditor from "@/components/guideLab/GuideDraftEditor.vue";
import { useGuideDraftContent } from "@/components/composables/useGuideDraftContent";
import DojoGuideEditor from "@/components/templates/DojoGuideEditor.vue";
import { emptyDojo } from "@/utils/dojoProject";
import { createGuideProject } from "@/utils/guideLab/guideProject";
import {
  createTeamEntryDraft,
  newDojoEntry,
  replaceTeamEntryMember,
} from "@/utils/teamEntryEdit";
import type { DojoProject } from "@/types/dojo";
import { parseGuideDraft } from "@/utils/guideLab/draft";
import { selectGuideExcerpt } from "@/utils/guideLab/draftEditor";

const source =
  "vs 火山 我方：鬼吞+奶切 备注：先补刀 vs 离封 我方：星熊+孔雀 御魂 1. 鬼吞：招财 2. 星熊：魅妖";
const fixture = () =>
  parseGuideDraft({
    title: "斗技",
    matchups: [
      {
        condition: "火山",
        base: [
          { picks: [["鬼吞"], ["奶切"]], onmyoji: ["神乐", "晴明"] },
          { picks: [["孔雀"]], onmyoji: ["源赖光"] },
        ],
        changes: [
          { when: "猜协战", baseRef: 1, pickOverrides: { "4": ["禅镜"] } },
        ],
      },
      { condition: "离封", base: [{ picks: [["星熊"], ["孔雀"]] }] },
    ],
    builds: [
      { hero: "鬼吞", sets: "招财" },
      { hero: "星熊", sets: "魅妖" },
    ],
    onmyoji: [{ name: "神乐", skills: ["疾风"] }],
  });

const nativeShowModal = Object.getOwnPropertyDescriptor(
  HTMLDialogElement.prototype,
  "showModal",
);
beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
  });
});
afterEach(() => {
  if (nativeShowModal)
    Object.defineProperty(
      HTMLDialogElement.prototype,
      "showModal",
      nativeShowModal,
    );
  else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
});

it("对应同一行粘贴的两个对局和独立御魂条目", () => {
  const draft = fixture();
  expect(selectGuideExcerpt(source, draft, { kind: "matchup", index: 0 })).toBe(
    "vs 火山 我方：鬼吞+奶切 备注：先补刀",
  );
  expect(selectGuideExcerpt(source, draft, { kind: "matchup", index: 1 })).toBe(
    "vs 离封 我方：星熊+孔雀",
  );
  expect(selectGuideExcerpt(source, draft, { kind: "build", index: 0 })).toBe(
    "1. 鬼吞：招财",
  );
});

function field(label: string) {
  const element = [
    ...document.querySelectorAll<HTMLLabelElement>(".guide-draft-dialog label"),
  ]
    .find((item) => item.textContent?.trim().startsWith(label))
    ?.querySelector<HTMLInputElement>("input");
  if (!element) throw new Error("找不到字段 " + label);
  return element;
}

async function textValue(
  element: HTMLInputElement,
  value: string,
  event = "input",
) {
  element.value = value;
  element.dispatchEvent(new Event(event, { bubbles: true }));
  await nextTick();
}
async function click(label: string) {
  const button = [
    ...document.querySelectorAll<HTMLButtonElement>(
      ".guide-draft-dialog button",
    ),
  ].find(
    (item) =>
      item.getAttribute("aria-label") === label ||
      item.textContent?.trim() === label,
  );
  if (!button) throw new Error("找不到按钮 " + label);
  button.click();
  await nextTick();
}

it("仅在确认时提交有效副本且保留同手多候选", async () => {
  const draft = fixture();
  const wrapper = mount(GuideDraftEditor, {
    props: { draft, original: source },
  });
  try {
    await textValue(field("适用条件"), "火山抢速");
    await click("编辑阵容 1");
    await click("第 1 手，添加候选");
    const name = document.querySelector<HTMLInputElement>(
      'input[aria-label="第 1 手名称"]',
    );
    if (!name) throw new Error("找不到候选名称");
    await textValue(name, "孔雀");
    await click("确定");
    await click("取消");
    expect(wrapper.emitted("close")).toHaveLength(1);
    expect(wrapper.emitted("apply")).toBeUndefined();
    expect(draft.title).toBe("斗技");
    expect(draft.matchups[0].base[0].picks[0]).toEqual(["鬼吞"]);
    await textValue(field("适用条件"), "<b>无效</b>");
    await click("确认导入");
    expect(wrapper.emitted("apply")).toBeUndefined();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      "只支持纯文本",
    );
    await textValue(field("适用条件"), "火山抢速");
    await click("确认导入");
    const result =
      wrapper.emitted<[ReturnType<typeof fixture>]>("apply")?.[0]?.[0];
    expect(result?.title).toBe("斗技");
    expect(result?.matchups[0].condition).toBe("火山抢速");
    expect(result?.matchups[0].base[0].picks[0]).toEqual(["鬼吞", "孔雀"]);
    expect(result?.matchups[0].base[0].onmyoji).toEqual(["神乐", "晴明"]);
  } finally {
    wrapper.unmount();
  }
});

async function editCard(name: string) {
  const card = [
    ...document.querySelectorAll<HTMLButtonElement>(".build-card"),
  ].find((button) => button.querySelector("strong")?.textContent === name);
  if (!card) throw new Error("找不到配置 " + name);
  card.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, detail: 2 }));
  await nextTick();
}
it("仅双击卡片才显示编辑表单，取消或按 Esc 不污染草稿和既有引用", async () => {
  const draft = fixture();
  const wrapper = mount(GuideDraftEditor, {
    props: { draft, editing: true, focusItem: { kind: "build", index: 0 } },
  });
  try {
    const panel = document.querySelector(".guide-draft-dialog")!;
    const card = panel.querySelectorAll(".build-card")[1];
    card.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    await nextTick();
    expect(card.getAttribute("aria-pressed")).toBe("true");
    expect(panel.querySelector('input[aria-label="四件套"]')).toBeNull();
    await editCard("星熊");
    expect(panel.querySelector(".config-dialog textarea")).toBeNull();
    expect(panel.querySelector(".config-dialog")?.textContent).not.toMatch(
      /编辑原文|填写原文|新增要求|配装备注/,
    );
    await click("清除四件套原文");
    await click("取消配置编辑");
    expect(panel.querySelector(".config-dialog")).toBeNull();
    await editCard("星熊");
    expect(panel.querySelector(".config-dialog")?.textContent).toContain(
      "魅妖",
    );
    panel
      .querySelector(".config-dialog")!
      .dispatchEvent(new Event("cancel", { bubbles: true, cancelable: true }));
    await nextTick();
    expect(wrapper.emitted("close")).toBeUndefined();
    await click("添加式神");
    await click("关闭配置编辑");
    expect(panel.querySelectorAll(".build-card")).toHaveLength(2);
    await click("保存并同步");
    expect(
      wrapper.emitted<[ReturnType<typeof fixture>]>("apply")![0][0].builds,
    ).toEqual(draft.builds);
  } finally {
    wrapper.unmount();
  }
});
it("从选中的配置打开并保存同一号位的多个主属性", async () => {
  const draft = fixture();
  Object.assign(draft.builds[1], {
    main246: [["生命%", "特殊属性"], null, ["爆伤"]],
    twoPiece: "散件防御优先",
    metric: "伤害",
    requirements: [{ kind: "relative", value: "速度比鬼吞慢" }],
  });
  const wrapper = mount(GuideDraftEditor, {
    props: {
      draft,
      original: source,
      editing: true,
      focusItem: { kind: "build", index: 1 },
    },
  });
  try {
    await editCard("星熊");
    expect(document.querySelector(".config-dialog")?.textContent).toContain(
      "魅妖",
    );
    const main = document.querySelector<HTMLElement>(
      '[aria-label="2 号位主属性"]',
    );
    if (!main) throw new Error("找不到二号位");
    const mainOption = (name: string) =>
      [...main.querySelectorAll("button")].find(
        (item) => item.textContent?.trim() === name,
      )!;
    expect(mainOption("生命加成").getAttribute("aria-pressed")).toBe("true");
    expect(
      main.querySelector('[aria-label="移除主属性 特殊属性"]'),
    ).toBeTruthy();
    mainOption("速度").click();
    await nextTick();
    await click("完成");
    await click("保存并同步");
    const result =
      wrapper.emitted<[ReturnType<typeof fixture>]>("apply")?.[0]?.[0];
    expect(result?.builds[0].sets).toBe("招财");
    expect(result?.builds[1]).toMatchObject({
      sets: "魅妖",
      main246: [["生命%", "特殊属性", "速"], null, ["爆伤"]],
      twoPiece: "散件防御优先",
      metric: "伤害",
      requirements: [{ kind: "relative", value: "速度比鬼吞慢" }],
    });
    expect(draft.builds[1].sets).toBe("魅妖");
  } finally {
    wrapper.unmount();
  }
});

it("配置只提供标准指标选项，清空指标和主属性恢复任意", async () => {
  const draft = fixture();
  draft.builds[0].main246[1] = ["命中", "原文条件"];
  const wrapper = mount(GuideDraftEditor, {
    props: {
      draft,
      editing: true,
      focusItem: { kind: "build", index: 0 },
    },
  });
  try {
    await editCard("鬼吞");
    const metric = document.querySelector<HTMLSelectElement>(
      'select[aria-label="计算指标"]',
    )!;
    metric.value = "7";
    metric.dispatchEvent(new Event("change", { bubbles: true }));
    await nextTick();
    expect(metric.selectedOptions[0]?.textContent?.trim()).toBe("速度");
    expect(() => field("指标原文")).toThrow();
    expect(metric.textContent).not.toContain("自定义");
    const any = document.querySelector<HTMLButtonElement>(
      '[aria-label="4 号位主属性"] button',
    )!;
    any.click();
    await nextTick();
    expect(any.getAttribute("aria-pressed")).toBe("true");
    metric.value = "0";
    metric.dispatchEvent(new Event("change", { bubbles: true }));
    await nextTick();
    await click("完成");
    await click("保存并同步");
    const result =
      wrapper.emitted<[ReturnType<typeof fixture>]>("apply")?.[0]?.[0];
    expect(result?.builds[0]).toMatchObject({
      metric: null,
      main246: [null, null, null],
    });
  } finally {
    wrapper.unmount();
  }
});

it("同一手的简称和全名不会重复添加，换人时保留其他候选", async () => {
  const { default: GuideDraftChoices } =
    await import("@/components/guideLab/GuideDraftChoices.vue");
  const { default: FormationAssetPicker } =
    await import("@/components/common/FormationAssetPicker.vue");
  const options = ["鬼王酒吞童子", "孔雀明王", "大天狗"].map((name, index) => ({
    name,
    id: String(index + 1),
    library: "shikigami" as const,
    avatar: "",
    rarity: "SSR",
  }));
  const wrapper = mount(GuideDraftChoices, {
    props: { label: "第 1 手", modelValue: ["鬼吞", "孔雀"], options },
    global: { stubs: { FormationAssetPicker: true } },
  });
  try {
    await wrapper.get(".choice-add").trigger("click");
    const picker = () => wrapper.getComponent(FormationAssetPicker);
    expect(picker().props("items")).toEqual([options[2]]);
    picker().vm.$emit("close");
    await nextTick();
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    await wrapper.get(".choice-name").trigger("click");
    expect(picker().props("items")).toEqual([options[0], options[2]]);
    picker().vm.$emit("select", options[2]);
    expect(wrapper.emitted("update:modelValue")).toEqual([
      [["大天狗", "孔雀"]],
    ]);
  } finally {
    wrapper.unmount();
  }
});

it("按对局条件编辑多套阵容，复制时带上配装且不串改，文字说明只保留一次", async () => {
  const buildId = crypto.randomUUID();
  const draft = fixture();
  draft.builds[0].buildId = buildId;
  const first = draft.matchups[0];
  first.base[0].buildRefs = { 1: [buildId] };
  first.operations = ["猜协战，我方4禅镜", "优先标记对方输出"];
  const wrapper = mount(GuideDraftEditor, {
    props: { draft },
  });
  try {
    const panel = document.querySelector(".guide-draft-dialog")!;
    expect(panel.textContent).not.toContain("变阵方式");
    expect(panel.querySelectorAll(".lineup-summary")).toHaveLength(3);
    expect(field("适用条件").value).toBe("火山");
    await click("编辑阵容 1");
    await click("复制阵容 1");
    await nextTick();
    await textValue(field("阵容 2"), "抢速");
    await click("编辑阵容 1");
    await click("第 1 手，移除鬼吞");
    const notes = panel.querySelector<HTMLTextAreaElement>(
      ".draft-content textarea",
    )!;
    expect(notes.value).toBe("优先标记对方输出");
    notes.value = "标记对方输出\n二技能拉条";
    notes.dispatchEvent(new Event("input", { bubbles: true }));
    await click("确认导入");
    const saved =
      wrapper.emitted<[ReturnType<typeof fixture>]>("apply")![0][0].matchups[0];
    expect(saved.changes).toEqual([]);
    expect(saved.base).toHaveLength(4);
    expect(saved.base[0].picks[0]).toEqual([]);
    expect(saved.base[1]).toMatchObject({
      label: "抢速",
      buildRefs: { 1: [buildId] },
    });
    expect(saved.base[1].picks[0]).toEqual(["鬼吞"]);
    expect(saved.base[3].picks).toEqual([["孔雀"], [], [], ["禅镜"], []]);
    expect(saved.operations).toEqual(["标记对方输出", "二技能拉条"]);
    expect(first.base).toHaveLength(2);
  } finally {
    wrapper.unmount();
  }
});
it("只改配装时保留已保存攻略的旧翻牌结构，避免重排手工图层", async () => {
  const draft = fixture();
  const wrapper = mount(GuideDraftEditor, {
    props: { draft, editing: true },
  });
  try {
    await click("配置");
    await editCard("鬼吞");
    await click("清除四件套原文");
    await click("完成");
    await click("保存并同步");
    expect(
      wrapper.emitted<[ReturnType<typeof fixture>]>("apply")![0][0].matchups,
    ).toEqual(draft.matchups);
  } finally {
    wrapper.unmount();
  }
});

it("原文默认跟随对局和配装，编辑字段不改原话，可以收起或切换全文", async () => {
  const wrapper = mount(GuideDraftEditor, {
    props: { draft: fixture(), original: source },
  });
  try {
    const panel = document.querySelector(".guide-draft-dialog")!;
    expect(panel.textContent).not.toMatch(/攻略标题|成图风格/);
    const quote = () => panel.querySelector(".source-text")?.textContent;
    expect(quote()).toBe("vs 火山 我方：鬼吞+奶切 备注：先补刀");
    await click("离封");
    expect(quote()).toBe("vs 离封 我方：星熊+孔雀");
    await textValue(field("适用条件"), "新标题");
    expect(quote()).toBe("vs 离封 我方：星熊+孔雀");
    await click("查看全文");
    expect(quote()).toBe(source);
    expect(panel.querySelector("mark")?.textContent).toBe(
      "vs 离封 我方：星熊+孔雀",
    );
    await click("配置");
    expect(panel.querySelector(".draft-sidebar")?.textContent).toContain(
      "第 1 组",
    );
    expect(panel.querySelector(".code-warning")).toBeNull();
    expect(quote()).toBe("1. 鬼吞：招财");
    await click("收起原文");
    expect(
      (panel.querySelector(".draft-reference") as HTMLElement).style.display,
    ).toBe("none");
    await click("对照原文");
    await click("添加式神");
    expect(quote()).toBe(source);
    expect(panel.querySelector("mark")).toBeNull();
  } finally {
    wrapper.unmount();
  }
});

it("没有原文的旧工作区不显示空的对照栏", () => {
  const wrapper = mount(GuideDraftEditor, {
    props: { draft: fixture(), editing: true },
  });
  try {
    expect(document.querySelector(".draft-reference")).toBeNull();
    expect(document.querySelector(".reference-toggle")).toBeNull();
  } finally {
    wrapper.unmount();
  }
});

it("同名多号机按配置组、稀有度和速度组合过滤，原有配置与文字配置区分提示", async () => {
  const first = { id: "code:a", title: "速攻", imported: true };
  const second = { id: "code:b", title: "中速", imported: true };
  const configs: GuideConfigChoice[] = [
    {
      key: "fast",
      group: first,
      rarity: "SP",
      name: "鬼吞",
      summary: "速度 ≥240 · 油赤子",
    },
    {
      key: "other",
      group: second,
      rarity: "SSR",
      name: "阎魔",
      summary: "散件",
    },
    {
      key: "slow",
      group: second,
      rarity: "SP",
      name: "鬼吞",
      summary: "速度 ≥210 · 火灵",
    },
    {
      key: "manual",
      group: { id: "builds:1", title: "第 1 组" },
      rarity: "SP",
      name: "鬼吞",
      summary: "手填",
    },
  ];
  const active = ref("fast");
  const wrapper = mount({
    components: { GuideEditorShell },
    setup: () => ({ configs, active }),
    template:
      '<GuideEditorShell title="测试" tab="config" :configs="configs" :active-config="active" @select-config="active=$event"><output>{{active}}</output></GuideEditorShell>',
  });
  try {
    const panel = document.querySelector(".guide-draft-dialog")!;
    const cards = () =>
      [...panel.querySelectorAll(".build-card")].map((b) => b.textContent);
    expect(cards()).toHaveLength(4);
    await click("中速");
    expect(cards()).toHaveLength(2);
    await click("SP");
    expect(cards()).toHaveLength(1);
    expect(active.value).toBe("slow");
    expect(panel.querySelector(".code-warning")).toBeNull();
    const input = panel.querySelector<HTMLInputElement>(
      '[aria-label="搜索配置"]',
    )!;
    await textValue(input, "240");
    expect(panel.querySelector("output")).toBeNull();
    await textValue(input, "210");
    expect(cards()).toHaveLength(1);
    expect(panel.querySelector("output")?.textContent).toBe("slow");
    await textValue(input, "");
    await click("第 1 组");
    expect(active.value).toBe("manual");
    expect(panel.querySelector(".code-warning")).toBeNull();
  } finally {
    wrapper.unmount();
  }
});

it("在空白 PVP 画布上手填适用条件与候选，并生成文本攻略标识", async () => {
  const project = emptyDojo();
  const wrapper = mount(DojoGuideEditor, { props: { project } });
  try {
    await click("新增对局");
    await textValue(field("适用条件"), "对方带控制");
    await click("第 1 手，添加候选");
    const name = document.querySelector<HTMLInputElement>(
      'input[aria-label="第 1 手名称"]',
    )!;
    await textValue(name, "冷门式神简称");
    await click("确定");
    await click("保存并同步");

    const saved = wrapper.emitted<[DojoProject]>("apply")?.[0][0];
    expect(saved?.guide?.draft.matchups[0]).toMatchObject({
      condition: "对方带控制",
      base: [{ picks: [["冷门式神简称"], [], [], [], []] }],
    });
    expect(saved?.guide?.keys.matchups[0].base).toHaveLength(1);
    expect(project.guide).toBeUndefined();
  } finally {
    wrapper.unmount();
  }
});

it("同一个攻略窗口保存阵容码和文字对局并保留已有标识", async () => {
  const data = vi.spyOn(catalog, "getAssetDataSource").mockReturnValue([]);
  const entry = newDojoEntry("battle", "原码阵容");
  const { source: team } = createTeamEntryDraft(entry);
  replaceTeamEntryMember(team, 1, 301);
  const code = { ...entry, source: team, scene: "原码对局" };
  const guide = createGuideProject(fixture(), "builtin-sakura");
  const project = { ...emptyDojo(), entries: [code], guide };
  const wrapper = mount(DojoGuideEditor, {
    props: {
      project,
      original: source,
      focusItem: { kind: "matchup", index: 1 },
    },
  });
  try {
    const panel = document.querySelector(".guide-draft-dialog")!;
    expect(panel.querySelector(".source-text")?.textContent).toContain("离封");
    expect(field("适用条件").value).toBe("离封");
    await textValue(field("适用条件"), "离封变阵");
    await click("原码对局");
    await textValue(field("适用条件"), "原码变阵");
    await click("保存并同步");

    const saved = wrapper.emitted<[DojoProject]>("apply")?.[0][0];
    expect(saved?.entries[0]).toMatchObject({
      id: code.id,
      scene: "原码变阵",
    });
    expect(toRaw(saved!.entries[0].source)).toBe(code.source);
    expect(saved?.guide?.id).toBe(guide.id);
    expect(saved?.guide?.keys.matchups).toEqual(guide.keys.matchups);
    expect(
      saved?.guide?.draft.matchups.map(({ condition }) => condition),
    ).toEqual(["火山", "离封变阵"]);
    expect(project.entries[0].scene).toBe("原码对局");
  } finally {
    wrapper.unmount();
    data.mockRestore();
  }
});

it("攻略编辑器按混合顺序显示对局和配置，删除并编辑后保留其余标识", async () => {
  const data = vi.spyOn(catalog, "getAssetDataSource").mockReturnValue([]);
  const battle = newDojoEntry("battle", "原码翻牌");
  const config = newDojoEntry("config", "原码配置");
  const { source: configSource } = createTeamEntryDraft(config);
  replaceTeamEntryMember(configSource, 1, 302, true);
  const guide = createGuideProject(fixture(), "builtin-sakura");
  const [first, second] = guide.keys.matchups.map(({ id }) => id);
  const [firstBuild, secondBuild] = guide.keys.builds;
  const project: DojoProject = {
    ...emptyDojo(),
    guide,
    entries: [battle, { ...config, source: configSource }],
    order: {
      battle: [first, battle.id, second],
      config: [firstBuild, config.id, secondBuild],
    },
  };
  const wrapper = mount(DojoGuideEditor, { props: { project } });
  try {
    const panel = document.querySelector(".guide-draft-dialog")!;
    const sidebar = () => [...panel.querySelectorAll(".sidebar-items button")];
    expect(sidebar().map((button) => button.textContent?.trim())).toEqual([
      "火山",
      "原码翻牌",
      "离封",
    ]);
    await click("配置");
    expect(sidebar().map((button) => button.textContent?.trim())).toEqual([
      "全部配置",
      "第 1 组1",
      "原码配置2",
      "第 2 组3",
      "阴阳师技能1 位",
    ]);
    expect(
      [...panel.querySelectorAll(".build-card")].map((card) => [
        card.querySelector(".build-copy strong")?.textContent,
        card.querySelector(".build-position")?.textContent,
      ]),
    ).toEqual([
      ["鬼吞", "1"],
      ["#302", "2"],
      ["星熊", "3"],
      ["神乐", undefined],
    ]);
    await click("翻牌");
    await click("删除对局");
    await click("离封");
    await textValue(field("适用条件"), "改名后的离封");
    await click("保存并同步");

    const saved = wrapper.emitted<[DojoProject]>("apply")?.[0][0];
    expect(saved?.order).toMatchObject({
      battle: [battle.id, second],
      config: project.order?.config,
    });
    expect(saved?.guide?.keys.matchups[0]).toEqual(guide.keys.matchups[1]);
  } finally {
    wrapper.unmount();
    data.mockRestore();
  }
});

it("草稿预览可追加到当前攻略或新建 PVP 画布", async () => {
  const wrapper = mount(GuideDraftEditor, {
    props: { draft: fixture(), appendAvailable: true },
  });
  try {
    await textValue(field("适用条件"), "追加对局");
    await click("追加到当前攻略");
    expect(wrapper.emitted("apply")).toBeUndefined();
    const appended =
      wrapper.emitted<[ReturnType<typeof fixture>]>("append")?.[0][0];
    expect(appended?.matchups[0].condition).toBe("追加对局");
    await click("新建 PVP 画布");
    expect(wrapper.emitted("apply")).toEqual([[appended]]);
  } finally {
    wrapper.unmount();
  }
});

it("阵容码和文字对局可以互选配装，也可以关联同一份文字配装", async () => {
  const loaded = vi
    .spyOn(catalog, "isAssetCatalogLoaded")
    .mockReturnValue(true);
  const data = vi
    .spyOn(catalog, "getAssetDataSource")
    .mockImplementation((library) =>
      library === "shikigami"
        ? [
            {
              id: "301",
              name: "鬼王酒吞童子",
              library,
              avatar: "",
              rarity: "SP",
            },
          ]
        : [],
    );
  const battle = newDojoEntry("battle", "有码阵容");
  const config = newDojoEntry("config", "有码配置");
  const { source: battleTeam } = createTeamEntryDraft(battle);
  const { source: configTeam } = createTeamEntryDraft(config);
  replaceTeamEntryMember(battleTeam, 1, 301);
  replaceTeamEntryMember(configTeam, 1, 301, true);
  const guide = createGuideProject(
    parseGuideDraft({
      matchups: [{ condition: "自由阵容", base: [{ picks: [["鬼吞"]] }] }],
      builds: [{ hero: "鬼吞", sets: "招财" }],
    }),
    "builtin-sakura",
  );
  const project = {
    ...emptyDojo(),
    guide,
    entries: [
      { ...battle, source: battleTeam },
      { ...config, source: configTeam },
    ],
    order: {
      battle: [battle.id, guide.keys.matchups[0].id],
      config: [guide.keys.builds[0], config.id],
    },
  };
  const wrapper = mount(DojoGuideEditor, {
    props: { project },
    global: { stubs: { FormationAssetPicker: true } },
  });
  const pickBuild = async (key: string) => {
    const picker = wrapper.getComponent(FormationAssetPicker);
    expect(picker.props("builds")?.some((item) => item.key === key)).toBe(true);
    picker.vm.$emit("selectBuild", key);
    picker.vm.$emit("close");
    await nextTick();
  };
  try {
    const textId = guide.keys.builds[0];
    await click("第 1 手，更换鬼王酒吞童子");
    expect(
      wrapper
        .getComponent(FormationAssetPicker)
        .props("builds")
        ?.map(({ key }) => key),
    ).toEqual(["text-" + textId + ":1", config.id + ":1"]);
    await pickBuild("text-" + textId + ":1");
    await click("自由阵容");
    await click("第 1 手，更换鬼吞");
    await pickBuild("code:" + config.id + ":1");
    await click("第 1 手，添加候选");
    await pickBuild(textId);
    await click("保存并同步");

    const saved = wrapper.emitted<[DojoProject]>("apply")?.[0][0];
    expect(saved?.entries[0].buildRefs).toEqual({
      1: { entryId: "text-" + textId, slot: 1 },
    });
    expect(saved?.guide?.draft.builds[0].buildId).toBe(textId);
    expect(saved?.guide?.draft.matchups[0].base[0].buildRefs).toEqual({
      1: ["code:" + config.id + ":1", textId],
    });
  } finally {
    wrapper.unmount();
    data.mockRestore();
    loaded.mockRestore();
  }
});

it("从翻牌打开整份攻略，按 ID 展开对应对局的第二套并能继续编辑其他对局", async () => {
  const data = vi.spyOn(catalog, "getAssetDataSource").mockReturnValue([]);
  const first = newDojoEntry("battle", "首发");
  const { source: team } = createTeamEntryDraft(first);
  replaceTeamEntryMember(team, 1, 301);
  const base = {
    ...first,
    source: team,
    scene: "分组对局",
    matchupId: "group",
  };
  const other = { ...first, source: team, id: "other", scene: "其他对局" };
  const project = {
    ...emptyDojo(),
    guide: createGuideProject(fixture(), "builtin-sakura"),
    entries: [other, base, { ...base, id: "alternative", title: "后手" }],
  };
  const wrapper = mount(DojoGuideEditor, {
    props: { project, focusEntryId: "alternative" },
  });
  try {
    const panel = document.querySelector(".guide-draft-dialog")!;
    expect(
      panel
        .querySelector(".sidebar-items [aria-current=true]")
        ?.textContent?.trim(),
    ).toBe("分组对局");
    expect(panel.querySelector<HTMLInputElement>(".lineup-title")?.value).toBe(
      "后手",
    );
    expect(panel.querySelector(".sidebar-items")?.textContent).toContain(
      "火山",
    );
    await textValue(field("适用条件"), "新条件");
    await click("其他对局");
    await textValue(field("适用条件"), "其他条件");
    await click("保存并同步");
    const saved = wrapper.emitted<[DojoProject]>("apply")?.[0][0];
    expect(saved?.entries.map((e) => e.scene)).toEqual([
      "其他条件",
      "新条件",
      "新条件",
    ]);
    expect(saved?.entries.slice(1).map((e) => e.matchupId)).toEqual([
      "group",
      "group",
    ]);
    expect(project.entries[2].scene).toBe("分组对局");
  } finally {
    wrapper.unmount();
    data.mockRestore();
  }
});

it("从配置码打开时定位对应筛选和成员，仍可切换整份攻略的翻牌与其他配置", async () => {
  const data = vi.spyOn(catalog, "getAssetDataSource").mockReturnValue([]);
  function config(title: string, id: number) {
    const entry = newDojoEntry("config", title);
    const { source } = createTeamEntryDraft(entry);
    replaceTeamEntryMember(source, 1, id, true);
    return { ...entry, source, qrModules: 41 };
  }
  const first = config("首套", 301),
    second = config("次套", 302);
  const project = {
    ...emptyDojo(),
    entries: [first, second],
    guide: createGuideProject(fixture(), "builtin-ink"),
  };
  const wrapper = mount(DojoGuideEditor, {
    props: { project, focusEntryId: second.id },
    global: { stubs: { TeamEntryFields: true } },
  });
  try {
    const panel = document.querySelector(".guide-draft-dialog")!;
    expect(
      panel
        .querySelector('[role="tab"][aria-selected=true]')
        ?.textContent?.trim(),
    ).toBe("配置");
    expect(
      panel.querySelector(".sidebar-items [aria-current=true]")?.textContent,
    ).toContain("次套");
    expect(
      panel.querySelector(".build-card[aria-pressed=true]")?.textContent,
    ).toContain("#302");
    expect(panel.querySelector(".code-warning")).toBeNull();
    await editCard("#302");
    expect(panel.querySelector(".code-warning")?.textContent).toContain("次套");
    await click("关闭配置编辑");
    expect(panel.querySelector(".build-position")?.textContent?.trim()).toBe(
      "2",
    );
    await click("全部配置");
    expect(
      [...panel.querySelectorAll(".build-position")].map((el) =>
        el.textContent?.trim(),
      ),
    ).toEqual(["1", "2", "3", "4"]);
    await click("翻牌");
    expect(field("适用条件").value).toBe("火山");
  } finally {
    wrapper.unmount();
    data.mockRestore();
  }
});

it("独立草稿只去除工作区的阵容码配装引用", () => {
  const buildId = crypto.randomUUID();
  const draft = parseGuideDraft(
    {
      matchups: [
        {
          base: [
            {
              picks: [["鬼吞", "鬼吞"]],
              buildRefs: { 1: ["code:team:1", buildId] },
            },
          ],
        },
      ],
      builds: [{ hero: "鬼吞", buildId }],
    },
    { projectRefs: true },
  );
  const { validated } = useGuideDraftContent(draft, {
    heroes: [],
    masters: [],
    suits: [],
    skills: [],
  });
  expect(validated(undefined, true).matchups[0].base[0]).toMatchObject({
    picks: [["鬼吞", "鬼吞"], [], [], [], []],
    buildRefs: { 1: [null, buildId] },
  });
  expect(draft.matchups[0].base[0].buildRefs).toEqual({
    1: ["code:team:1", buildId],
  });
});

it("十四份文字配置按五位分组，定位、搜索与新增不改变条目顺序", async () => {
  const draft = parseGuideDraft({
    builds: Array.from({ length: 14 }, (_, i) => ({
      hero: "式神" + (i + 1),
      sets: "招财",
    })),
    onmyoji: [{ name: "神乐", skills: ["疾风"] }],
  });
  const loaded = vi
    .spyOn(catalog, "isAssetCatalogLoaded")
    .mockReturnValue(true);
  const data = vi
    .spyOn(catalog, "getAssetDataSource")
    .mockImplementation((library) =>
      library === "shikigami"
        ? ["新增式神甲", "新增式神乙"].map((name, i) => ({
            name,
            id: String(101 + i),
            library,
            rarity: "SR",
            avatar: "",
          }))
        : [],
    );
  const wrapper = mount(GuideDraftEditor, {
    props: { draft, focusItem: { kind: "build", index: 11 } },
    global: { stubs: { FormationAssetPicker: true } },
  });
  async function addHero(name: string) {
    await click("添加式神");
    await click("配置式神，选择式神");
    const picker = wrapper.getComponent(FormationAssetPicker);
    const item = picker.props("items").find((asset) => asset.name === name);
    picker.vm.$emit("select", item!);
    await nextTick();
    await click("完成");
  }
  try {
    const panel = document.querySelector(".guide-draft-dialog")!;
    const cards = () =>
      [...panel.querySelectorAll(".build-card strong")].map(
        (el) => el.textContent,
      );
    expect(
      [...panel.querySelectorAll(".config-count")].map((el) =>
        el.textContent?.trim(),
      ),
    ).toEqual(["1–5", "6–10", "11–14", "1 位"]);
    expect(
      panel.querySelector(".sidebar-items [aria-current=true]")?.textContent,
    ).toContain("第 3 组");
    expect(cards()).toEqual(["式神11", "式神12", "式神13", "式神14"]);
    expect(
      panel.querySelector(".build-card[aria-pressed=true] strong")?.textContent,
    ).toBe("式神12");
    const search = panel.querySelector<HTMLInputElement>(
      '[aria-label="搜索配置"]',
    )!;
    await textValue(search, "式神14");
    expect(cards()).toEqual(["式神14"]);
    expect(panel.querySelector(".build-position")?.textContent?.trim()).toBe(
      "14",
    );
    await textValue(search, "");
    await click("第 2 组");
    expect(cards()).toEqual(["式神6", "式神7", "式神8", "式神9", "式神10"]);
    await addHero("新增式神甲");
    expect(cards()).toHaveLength(5);
    expect(cards()[4]).toBe("新增式神甲");
    await addHero("新增式神乙");
    expect(cards()).toEqual(["新增式神乙"]);
    await click("阴阳师技能");
    expect(cards()).toEqual(["神乐"]);
    expect(panel.textContent).not.toContain("阵容码");
  } finally {
    wrapper.unmount();
    data.mockRestore();
    loaded.mockRestore();
  }
});
it("翻牌队的本队配装和阴阳师技能只在翻牌中编辑，六位配置组不拆分", async () => {
  const data = vi.spyOn(catalog, "getAssetDataSource").mockReturnValue([]);
  const battle = newDojoEntry("battle", "不进配置的出战队");
  const config = newDojoEntry("config", "六人配装");
  const team = createTeamEntryDraft(battle).source;
  replaceTeamEntryMember(team, 1, 301, true);
  replaceTeamEntryMember(team, 0, 12);
  const six = createTeamEntryDraft(config).source;
  six.slotCount = 7;
  six.formation.members.push({ ...six.formation.members[5], index: 6 });
  for (let slot = 1; slot <= 6; slot++)
    replaceTeamEntryMember(six, slot, 400 + slot, true);
  const project = {
    ...emptyDojo(),
    entries: [
      { ...battle, source: team, qrModules: 41 },
      { ...config, source: six, qrModules: 41 },
    ],
  };
  const wrapper = mount(DojoGuideEditor, {
    props: { project },
    global: { stubs: { TeamEntryFields: true } },
  });
  try {
    const panel = document.querySelector(".guide-draft-dialog")!;
    const details = panel.querySelector<HTMLDetailsElement>(".equipment")!;
    expect(details.textContent).toContain("本队御魂与技能");
    details.open = true;
    details.dispatchEvent(new Event("toggle"));
    await nextTick();
    expect(
      details.querySelector("team-entry-fields-stub")?.getAttribute("role"),
    ).toBe("battle");
    await click("配置");
    expect(panel.textContent).not.toContain("不进配置的出战队");
    expect(panel.textContent).not.toContain("阵容码");
    expect(panel.querySelectorAll(".build-card")).toHaveLength(6);
    expect(panel.querySelectorAll(".config-count")).toHaveLength(1);
    expect(panel.querySelector(".config-count")?.textContent?.trim()).toBe(
      "1–6",
    );
    expect(panel.querySelector(".sidebar-items")?.textContent).toContain(
      "六人配装",
    );
  } finally {
    wrapper.unmount();
    data.mockRestore();
  }
});

it("技能选择排除已有阴阳师及简称，修改人选清空旧技能，不显示适用条件", async () => {
  const loaded = vi
    .spyOn(catalog, "isAssetCatalogLoaded")
    .mockReturnValue(true);
  const data = vi
    .spyOn(catalog, "getAssetDataSource")
    .mockImplementation((library) =>
      library === "onmyoji"
        ? ["神乐", "藤原道长", "晴明"].map((name, i) => ({
            library,
            name,
            id: String(i + 10),
            avatar: "",
          }))
        : [],
    );
  const draft = parseGuideDraft({
    onmyoji: [
      { name: "神乐", skills: ["疾风"], when: "旧技能说明" },
      { name: "道长", skills: ["破阵奏曲"] },
    ],
  });
  const wrapper = mount(GuideDraftEditor, {
    props: { draft, editing: true },
    global: { stubs: { FormationAssetPicker: true } },
  });
  try {
    const panel = document.querySelector(".guide-draft-dialog")!;
    expect(panel.textContent).not.toContain("攻略前言");
    await click("新增阴阳师技能");
    await click("技能所属阴阳师，选择阴阳师");
    const picker = wrapper.getComponent(FormationAssetPicker);
    expect(picker.props("items").map((i) => i.name)).toEqual(["晴明"]);
    expect(panel.querySelector(".config-dialog")?.textContent).not.toMatch(
      /适用条件|使用输入值/,
    );
    expect(panel.querySelector(".config-dialog textarea")).toBeNull();
    await click("取消配置编辑");
    await editCard("神乐");
    await click("技能所属阴阳师，更换神乐");
    const replace = wrapper.getComponent(FormationAssetPicker);
    expect(replace.props("items").map((i) => i.name)).toEqual(["神乐", "晴明"]);
    replace.vm.$emit("select", replace.props("items")[1]);
    await nextTick();
    await click("完成");
    await click("保存并同步");
    expect(wrapper.emitted<[typeof draft]>("apply")?.[0][0].onmyoji[0]).toEqual(
      { name: "晴明", skills: [], when: "" },
    );
  } finally {
    wrapper.unmount();
    data.mockRestore();
    loaded.mockRestore();
  }
});
