import { ElSwitch } from "element-plus";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import DojoPresetPanel from "@/components/flow/DojoPresetPanel.vue";
import { pvpThemes } from "@/configs/pvpThemes";
import type { DojoEntry, DojoProject } from "@/types/dojo";
import { emptyDojo, emptyRegular, restoreDojo } from "@/utils/dojoProject";
import { createGuideProject } from "@/utils/guideLab/guideProject";
import { newDojoEntry } from "@/utils/teamEntryEdit";
import type {
  LinkedGroup,
  LinkedMember,
  LinkedResult,
} from "@/utils/linkedTeams";

enableAutoUnmount(afterEach);

vi.mock("@/configs/assetCatalog", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/configs/assetCatalog")>()),
  getAssetDataSource: () => [],
}));

describe("PVP 版式持久化", () => {
  it("新建默认长图，旧项目保持分页，常规项目没有 PVP 版式", () => {
    const project = emptyDojo();
    expect(project).toMatchObject({
      dojoLayout: "long",
      longEdition: "article",
    });
    expect(restoreDojo(JSON.parse(JSON.stringify(project)))?.dojoLayout).toBe(
      "long",
    );
    expect(
      restoreDojo({ ...project, layout: undefined, dojoLayout: undefined }),
    ).toMatchObject({ layout: "dojo", dojoLayout: "pages" });
    expect(restoreDojo({ ...project, dojoLayout: undefined })?.dojoLayout).toBe(
      "pages",
    );
    expect(emptyRegular()).not.toHaveProperty("dojoLayout");
    for (const layout of ["portrait", "cover"]) {
      expect(restoreDojo({ ...project, layout })).not.toHaveProperty(
        "dojoLayout",
      );
    }
  });
});

describe("DojoPresetPanel", () => {
  const render = (project: DojoProject) => {
    const wrapper = mount(DojoPresetPanel, {
      props: { project, disabled: false },
      attachTo: document.body,
      global: {
        components: { ElSwitch },
      },
    });
    const button = (label: string) =>
      wrapper.findAll("button").find((item) => item.text() === label)!;
    return { wrapper, button };
  };

  it("思祸只显示一张卡，原来的主题仍能恢复名称和选择", async () => {
    const project = { ...emptyDojo(), theme: "builtin-sakura" };
    const { wrapper } = render(project);
    const gallery = wrapper.get('[role="group"][aria-label="主题风格"]');
    const mainChoices = () => gallery.findAll("button");
    const coverChoice = '[aria-label="题图样式"]';
    expect(
      mainChoices().map((choice) => choice.attributes("aria-label")),
    ).toEqual(["思祸", "神龙平", "禅吞凤", "骷吸", "平岳", "座凤阎"]);
    expect(wrapper.get('button[aria-label="主题风格"]').text()).toContain(
      "花见春笺",
    );
    expect(gallery.find('[aria-pressed="true"]').exists()).toBe(false);
    expect(gallery.find(coverChoice).exists()).toBe(false);
    expect(wrapper.emitted("change")).toBeUndefined();

    for (const [id, name] of [
      ["pvp-si-tun-huo", "思吞祸"],
      ["pvp-huo-si-ku-xi", "祸思"],
    ]) {
      const restored = restoreDojo({ ...project, theme: id })!;
      expect(restored.theme).toBe(id);
      await wrapper.setProps({ project: restored });
      expect(wrapper.get('button[aria-label="主题风格"]').text()).toContain(
        name,
      );
      expect(mainChoices()).toHaveLength(6);
    }
    const main = gallery.get('button[aria-label="思祸"]');
    const other = gallery.get('button[aria-label="骷吸"]');
    expect(main.get("img").attributes("src")).not.toBe(
      other.get("img").attributes("src"),
    );
    await main.trigger("click");
    expect(wrapper.emitted("change")?.[0]).toEqual([
      { theme: "pvp-si-huo-shi", customTemplate: undefined },
    ]);
    await wrapper.setProps({
      project: { ...project, theme: "pvp-si-huo-shi" },
    });
    expect(main.attributes("aria-pressed")).toBe("true");
    expect(gallery.find(coverChoice).exists()).toBe(false);
    await other.trigger("click");
    expect(wrapper.emitted("change")?.[1]).toEqual([
      { theme: "pvp-huo-si-ku-xi-alt", customTemplate: undefined },
    ]);
    await wrapper.setProps({
      project: { ...project, theme: "pvp-huo-si-ku-xi-alt" },
    });
    expect(main.attributes("aria-pressed")).toBe("false");
    expect(other.attributes("aria-pressed")).toBe("true");
    expect(gallery.find(coverChoice).exists()).toBe(false);

    await wrapper.setProps({ project: { ...emptyRegular(), layout: "cover" } });
    expect(gallery.find(coverChoice).exists()).toBe(false);
    expect(mainChoices().some((choice) => choice.text() === "花见春笺")).toBe(
      true,
    );
    expect(mainChoices().some((choice) => choice.text() === "思祸")).toBe(
      false,
    );
  });

  it("PVP 画布可切换版式，恢复默认预设保留文案和阵容", async () => {
    const project = {
      ...emptyDojo(),
      dojoLayout: undefined,
      title: "道馆攻略",
      note: "本周适用",
      entries: [battle],
    };
    const { wrapper, button } = render(project);
    expect(button("分页").attributes("aria-pressed")).toBe("true");
    await button("长图").trigger("click");
    expect(wrapper.emitted("change")).toEqual([[{ dojoLayout: "long" }]]);

    await button("恢复默认").trigger("click");
    const changes = wrapper.emitted<[Partial<DojoProject>]>("change")!;
    expect({ ...project, ...changes[1][0] }).toMatchObject({
      dojoLayout: "long",
      title: "道馆攻略",
      note: "本周适用",
      entries: [{ title: "先手队", speed: "晴明 > 136", operation: "锁技能" }],
    });

    await wrapper.setProps({ project: emptyRegular() });
    expect(button("长图")).toBeUndefined();
    expect(button("分页")).toBeUndefined();
    expect(button("竖版").attributes("aria-pressed")).toBe("true");
  });

  it("码内说明开关随攻略预设保存，保留其他规则", async () => {
    const project = { ...emptyDojo(), entries: [battle] };
    project.presentation.rules = { bounds: "full", hidden: ["skills"] };
    const { wrapper, button } = render(project);
    const selector = '[role="switch"][aria-label="显示码内说明"]';
    await wrapper.get('button[aria-label="翻牌阵容设置"]').trigger("click");
    expect(wrapper.get(selector).attributes("aria-checked")).toBe("true");
    await wrapper.get(selector).trigger("click");
    const updates = wrapper.emitted<[Partial<DojoProject>]>("change")!;
    const hidden = restoreDojo({ ...project, ...updates[0][0] })!;
    expect(hidden.presentation.rules).toEqual({
      bounds: "full",
      hidden: ["skills", "note"],
    });
    await wrapper.setProps({ project: hidden });
    expect(wrapper.get(selector).attributes("aria-checked")).toBe("false");
    await wrapper.get(selector).trigger("click");
    expect(updates[1][0].presentation).toEqual(project.presentation);

    await button("恢复默认").trigger("click");
    expect(updates[2][0].presentation).toEqual(emptyDojo().presentation);
    await wrapper.setProps({ project: emptyRegular() });
    expect(wrapper.find(selector).exists()).toBe(false);
  });

  const battle: DojoEntry = {
    id: "battle",
    role: "battle",
    title: "先手队",
    speed: "晴明 > 136",
    operation: "锁技能",
    source: newDojoEntry("battle", "先手队").source,
  };

  const emptyResult = (): LinkedResult => ({
    configs: [],
    battles: [],
    warnings: [],
    matched: 0,
    total: 0,
  });

  const projectedBattle = (members: LinkedMember[]): LinkedGroup => ({
    entryId: battle.id,
    title: battle.title,
    members,
    speed: battle.speed ?? "",
    scene: "",
    operation: battle.operation ?? "",
  });

  it("旧存档继续显示原分区，恢复默认后使用基础长图", async () => {
    const project = restoreDojo({ ...emptyDojo(), longEdition: undefined })!;
    expect(project.longEdition).toBeUndefined();
    const { wrapper, button } = render(project);
    expect(button("旧版长图")).toBeUndefined();
    expect(button("基础长图")).toBeUndefined();
    const sections = wrapper.get('[aria-label="长图章节"]');
    expect(
      sections
        .findAll('input[type="checkbox"]')
        .map((item) => item.attributes("aria-label")),
    ).toEqual([
      "题图",
      "标题与概览",
      "作者信息",
      "前言",
      "翻牌阵容",
      "御魂配置",
      "阴阳师技能",
      "阵容码",
    ]);
    const preface = sections.get<HTMLInputElement>('input[aria-label="前言"]');
    expect(preface.element.checked).toBe(false);
    expect(preface.element.disabled).toBe(false);
    // Before the first import, preset groups remain usable without a target layer.
    expect(button("标题与概览").attributes("disabled")).toBeUndefined();
    expect(button("题图").attributes("disabled")).toBeDefined();

    await preface.setValue(true);
    const changes = wrapper.emitted<[Partial<DojoProject>]>("change")!;
    expect(changes[0][0]).toEqual({ longSections: { preface: true } });
    expect(wrapper.emitted("locate-section")).toBeUndefined();
    await wrapper.setProps({ project: { ...project, ...changes[0][0] } });
    expect(preface.element.checked).toBe(true);

    await button("恢复默认").trigger("click");
    expect(changes[1][0].longEdition).toBe("article");
    await wrapper.setProps({ project: { ...project, ...changes[1][0] } });
    expect(
      wrapper.get<HTMLInputElement>('input[aria-label="前言"]').element.checked,
    ).toBe(false);
    expect(wrapper.find('input[aria-label="页尾"]').exists()).toBe(true);
  });

  it("基础长图的翻牌、配装和技能选项独立保存，分页仍使用原有名称设置", async () => {
    const project = {
      ...emptyDojo(),
      longDisplay: { skill: "text" as const },
    };
    const { wrapper, button } = render(project);
    expect(wrapper.find('[aria-label="长图模板"]').exists()).toBe(false);
    expect(button("基础长图")).toBeUndefined();
    expect(button("旧版长图")).toBeUndefined();
    expect(wrapper.find('input[aria-label="标题"]').exists()).toBe(true);
    expect(wrapper.find('input[aria-label="标题与概览"]').exists()).toBe(false);
    expect(
      wrapper.get<HTMLInputElement>('input[aria-label="页尾"]').element.checked,
    ).toBe(false);

    await wrapper.get('button[aria-label="翻牌阵容设置"]').trigger("click");
    const lineupNames = wrapper.get(
      '[role="switch"][aria-label="显示式神名称"]',
    );
    expect(lineupNames.attributes("aria-checked")).toBe("false");
    await lineupNames.trigger("click");
    expect(wrapper.emitted("change")?.[0]).toEqual([
      { longDetails: { pickNames: true } },
    ]);

    await wrapper.get('button[aria-label="御魂配置设置"]').trigger("click");
    const suits = wrapper
      .findAll("label")
      .find((label) => label.text().startsWith("御魂套装"))!
      .get<HTMLSelectElement>("select");
    expect(suits.element.value).toBe("icons");
    await suits.setValue("both");
    expect(wrapper.emitted("change")?.[1]).toEqual([
      { longDisplay: { skill: "text", soul: "both" } },
    ]);

    await wrapper.get('button[aria-label="阴阳师技能设置"]').trigger("click");
    const levels = wrapper.get('[role="switch"][aria-label="显示技能等级"]');
    expect(levels.attributes("aria-checked")).toBe("false");
    await levels.trigger("click");
    expect(wrapper.emitted("change")?.[2]).toEqual([
      { longDetails: { skillLevels: true } },
    ]);

    await wrapper.setProps({
      result: { ...emptyResult(), battles: [projectedBattle([])] },
    });
    await wrapper
      .get<HTMLInputElement>('input[aria-label="页尾"]')
      .setValue(true);
    expect(wrapper.emitted("change")?.[3]).toEqual([
      { longSections: { footer: true } },
    ]);
    expect(wrapper.emitted("locate-section")).toEqual([["footer"]]);

    await wrapper.setProps({ project: { ...project, dojoLayout: "pages" } });
    expect(button("基础长图")).toBeUndefined();
    expect(
      wrapper
        .get('[role="switch"][aria-label="显示式神名称"]')
        .attributes("aria-checked"),
    ).toBe("true");
  });

  it("基础长图保留阵容码的章节标题设置", async () => {
    const project = { ...emptyDojo(), showQr: true };
    const { wrapper } = render(project);
    const qr = wrapper.get<HTMLInputElement>('input[aria-label="阵容码"]');
    expect(qr.element.checked).toBe(true);
    await wrapper.get('button[aria-label="阵容码设置"]').trigger("click");
    expect(
      wrapper
        .get('[role="switch"][aria-label="显示章节标题"]')
        .attributes("aria-checked"),
    ).toBe("true");
    expect(wrapper.emitted("change")).toBeUndefined();
  });

  it("作者信息跟随当前长图，点子项定位，隐藏后保留开关", async () => {
    const project = {
      ...emptyDojo(),
      longSections: { author: true },
      longDetails: { authorBio: false },
    };
    const { wrapper, button } = render(project);
    await wrapper.setProps({
      result: { ...emptyResult(), battles: [projectedBattle([])] },
    });
    const author = button("作者信息");
    await author.trigger("click");
    expect(author.attributes("aria-expanded")).toBe("true");
    await author.trigger("click");
    expect(author.attributes("aria-expanded")).toBe("false");
    expect(wrapper.emitted("locate-section")).toEqual([["author", "preview"]]);
    await author.trigger("click");
    expect(button("简介").attributes("disabled")).toBeDefined();
    await button("头像").trigger("click");
    await button("名字").trigger("click");
    expect(wrapper.emitted("locate-section")).toEqual([
      ["author", "preview"],
      ["author", "preview"],
      ["authorAvatar"],
      ["authorName"],
    ]);
    await wrapper
      .get<HTMLInputElement>('[aria-label="作者信息"]')
      .setValue(false);
    const patch = wrapper.emitted<[Partial<DojoProject>]>("change")![0][0];
    expect(restoreDojo({ ...project, ...patch })).toMatchObject({
      longSections: { author: false },
      longDetails: { authorBio: false },
    });
  });

  it("可定位阵容自带的御魂与技能，隐藏章节不可定位或展开", async () => {
    const project = {
      ...emptyDojo(),
      entries: [battle],
      longSections: { cover: false, builds: false },
    };
    const { wrapper } = render(project);
    const fields = {
      skills: "",
      sets: "",
      twoPiece: "",
      metric: "",
      mainStats: "",
      requirements: "",
    };
    await wrapper.setProps({
      result: {
        ...emptyResult(),
        battles: [
          projectedBattle([
            {
              ...fields,
              name: "晴明",
              asset: { library: "onmyoji", assetId: "10" },
              skills: "言灵·星",
            },
            {
              ...fields,
              name: "须佐之男",
              asset: { library: "shikigami", assetId: "389" },
              sets: "狂骨",
              inlineBuild: true,
            },
          ]),
        ],
      },
    });
    expect(
      wrapper.get('[aria-label="定位到御魂配置"]').attributes("disabled"),
    ).toBeDefined();
    expect(wrapper.find('button[aria-label="御魂配置设置"]').exists()).toBe(
      false,
    );
    await wrapper.get('button[aria-label="阴阳师技能设置"]').trigger("click");
    expect(wrapper.emitted("change")).toBeUndefined();
    await wrapper.get<HTMLInputElement>('[aria-label="前言"]').setValue(true);
    expect(wrapper.emitted("change")?.[0]).toEqual([
      { longSections: { cover: false, builds: false, preface: true } },
    ]);
    expect(wrapper.emitted("locate-section")).toEqual([
      ["skills", "preview"],
      ["preface"],
    ]);
  });

  it("长图只展开当前显示的章节，隐藏后重新显示保持折叠", async () => {
    const project = {
      ...emptyDojo(),
      longEdition: undefined,
      longDetails: { counts: false },
    };
    const { wrapper, button } = render(project);
    const title = wrapper.get('button[aria-label="标题与概览设置"]');
    const lineups = wrapper.get('button[aria-label="翻牌阵容设置"]');
    const titleSwitch = '[role="switch"][aria-label="显示标题"]';
    expect(wrapper.find(titleSwitch).exists()).toBe(false);
    expect(title.attributes("aria-expanded")).toBe("false");
    await title.trigger("click");
    expect(title.attributes("aria-expanded")).toBe("true");
    expect(
      wrapper
        .get('[role="switch"][aria-label="显示数量说明"]')
        .attributes("aria-checked"),
    ).toBe("false");
    await wrapper.get(titleSwitch).trigger("click");
    expect(wrapper.emitted("change")?.[0]).toEqual([
      { longDetails: { counts: false, title: false } },
    ]);

    await lineups.trigger("click");
    expect(title.attributes("aria-expanded")).toBe("false");
    expect(wrapper.find(titleSwitch).exists()).toBe(false);
    expect(lineups.attributes("aria-expanded")).toBe("true");
    await wrapper
      .get('[role="switch"][aria-label="显示式神名称"]')
      .trigger("click");
    expect(wrapper.emitted("change")?.[1]).toEqual([
      { showNames: false, longDetails: { counts: false, buildNames: true } },
    ]);

    const checkbox = wrapper.get<HTMLInputElement>('[aria-label="翻牌阵容"]');
    await checkbox.setValue(false);
    expect(checkbox.element.checked).toBe(true);
    expect(wrapper.emitted("change")?.[2]).toEqual([
      { longSections: { lineups: false } },
    ]);
    await wrapper.setProps({
      project: { ...project, longSections: { lineups: false } },
    });
    expect(wrapper.find('button[aria-label="翻牌阵容设置"]').exists()).toBe(
      false,
    );
    await wrapper.setProps({ project });
    expect(
      wrapper
        .get('button[aria-label="翻牌阵容设置"]')
        .attributes("aria-expanded"),
    ).toBe("false");
    await button("恢复默认").trigger("click");
    expect(wrapper.emitted("change")?.[3]).toEqual([
      expect.objectContaining({ longDetails: undefined }),
    ]);
  });

  it("标题和数量都清空时收起说明区，重新勾选恢复两项且不影响其他区域", async () => {
    const project = {
      ...emptyDojo(),
      longEdition: undefined,
      longSections: { cover: false },
      longDetails: { title: false, counts: false, tactics: false },
    };
    const { wrapper } = render(project);
    const toggle = wrapper.get<HTMLInputElement>(
      'input[aria-label="标题与概览"]',
    );
    expect(toggle.element.checked).toBe(false);
    expect(wrapper.find('[aria-label="标题与概览设置"]').exists()).toBe(false);
    await toggle.setValue(true);
    expect(wrapper.emitted("change")?.[0]).toEqual([
      {
        longSections: { cover: false, description: true },
        longDetails: { title: true, counts: true, tactics: false },
      },
    ]);
  });

  it("旧版长图保留阵容码开关和直接定位，缺少可出图来源时清楚显示状态", async () => {
    const project = {
      ...emptyDojo(),
      longEdition: undefined,
      entries: [battle],
    };
    const { wrapper } = render(project);
    const result = { ...emptyResult(), battles: [projectedBattle([])] };
    await wrapper.setProps({ result });
    const code = wrapper.get<HTMLInputElement>('[aria-label="阵容码"]');
    expect(code.element.disabled).toBe(false);
    expect(code.attributes("title")).toContain("重新导入原图");
    expect(
      wrapper.find('[role="switch"][aria-label="显示阵容码"]').exists(),
    ).toBe(false);
    expect(
      wrapper.get('[aria-label="定位到阵容码"]').attributes("disabled"),
    ).toBeDefined();
    await code.setValue(true);
    expect(wrapper.emitted("change")).toEqual([[{ showQr: true }]]);
    expect(wrapper.emitted("locate-section")).toBeUndefined();
    await wrapper.setProps({ project: { ...project, showQr: true } });
    await wrapper.get('[aria-label="定位到阵容码"]').trigger("click");
    expect(wrapper.emitted("locate-section")).toEqual([["codes"]]);

    await wrapper.setProps({
      project: { ...project, entries: [{ ...battle, edited: true }] },
    });
    expect(code.element.disabled).toBe(true);
    expect(code.element.closest("li")?.textContent).toContain("暂无内容");
    const builds = wrapper.get<HTMLInputElement>('[aria-label="御魂配置"]');
    expect(builds.element.disabled).toBe(true);
  });

  it("文字攻略和阵容码共用版式和主题，仅对阵容码提供专用设置", async () => {
    const guide = createGuideProject(
      {
        title: "文字攻略",
        matchups: [],
        builds: [],
        onmyoji: [{ name: "神乐", skills: ["疾风"], when: "" }],
        unresolved: [],
      },
      "builtin-ink",
    );
    const project = { ...emptyDojo(), guide };
    const { wrapper, button } = render(project);
    await wrapper.setProps({
      result: {
        configs: [],
        battles: [],
        skills: [
          { title: "神乐", members: [], speed: "", scene: "", operation: "" },
        ],
        warnings: ["未匹配的配置"],
        matched: 0,
        total: 0,
      },
    });
    expect(wrapper.get('[role="status"]').text()).toContain("1 项阴阳师技能");
    expect(wrapper.text()).not.toMatch(/待核对|未匹配的配置/);
    const codeNote = '[role="switch"][aria-label="显示码内说明"]';
    const qr = '[role="switch"][aria-label="显示阵容码"]';
    const speed = '[role="switch"][aria-label="显示配速链"]';
    expect(wrapper.find(codeNote).exists()).toBe(false);
    expect(wrapper.find(qr).exists()).toBe(false);
    expect(wrapper.find(speed).exists()).toBe(false);
    await wrapper.get('button[aria-label="阴阳师技能设置"]').trigger("click");
    expect(
      wrapper
        .get('[role="switch"][aria-label="显示适用说明"]')
        .attributes("aria-checked"),
    ).toBe("true");

    await button("分页").trigger("click");

    await wrapper.setProps({
      project: { ...project, dojoLayout: "pages", entries: [battle] },
    });
    expect(wrapper.find(codeNote).exists()).toBe(true);
    expect(wrapper.find(qr).exists()).toBe(true);
    expect(wrapper.find(speed).exists()).toBe(true);
    expect(button(pvpThemes[0].name).attributes("aria-pressed")).toBe("true");
    await button(pvpThemes[1].name).trigger("click");
    expect(wrapper.emitted("change")).toEqual([
      [{ dojoLayout: "pages" }],
      [expect.objectContaining({ theme: pvpThemes[1].id })],
    ]);
  });
});
