import {
  ElButton,
  ElDialog,
  ElForm,
  ElFormItem,
  ElInput,
  ElSwitch,
} from "element-plus";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import DojoPresetPanel from "@/components/flow/DojoPresetPanel.vue";
import ThemeGallery from "@/components/flow/ThemeGallery.vue";
import { pvpThemes } from "@/configs/pvpThemes";
import type { DojoEntry, DojoProject } from "@/types/dojo";
import type { TeamTemplate } from "@/types/teamTemplate";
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
        components: {
          ElButton,
          ElDialog,
          ElForm,
          ElFormItem,
          ElInput,
          ElSwitch,
        },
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
    ).toEqual(["倚梦飞行", "思祸", "神龙平", "禅吞凤", "骷吸", "平岳"]);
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

  it.each(["portrait", "cover", "dojo"] as const)(
    "%s 预设首位是倚梦飞行，第七套在设置里回显并可选",
    async (layout) => {
      const pvp = layout === "dojo";
      const theme = pvp ? "pvp-ping-yue-zuo-huo-shan-alt" : "builtin-pulse";
      const lastName = pvp ? "座凤阎" : "星轨阵列";
      const project = {
        ...(pvp ? emptyDojo() : emptyRegular()),
        layout,
        theme,
        customTemplate: undefined,
      };
      const { wrapper } = render(project);
      const personal: TeamTemplate = {
        kind: "onmyoji-flow-team-template",
        version: 1,
        id: "personal",
        name: "个人主题",
        graph: { nodes: [], edges: [] },
        repeatRules: [],
      };
      await wrapper.setProps({ templates: [personal] });
      const compact = wrapper.get('[role="group"][aria-label="主题风格"]');
      expect(compact.findAll("button")).toHaveLength(6);
      expect(compact.findAll("button")[0].text()).toBe("倚梦飞行");
      expect(compact.find('[aria-pressed="true"]').exists()).toBe(false);
      expect(wrapper.get('button[aria-label="主题风格"]').text()).toContain(
        lastName,
      );
      await wrapper.get('button[aria-label="更多主题设置"]').trigger("click");
      expect(wrapper.emitted("content-settings")).toEqual([["theme"]]);

      const templates = layout === "portrait" ? [personal] : undefined;
      const settings = mount(ThemeGallery, {
        props: { selected: theme, pvp, templates },
      });
      expect(settings.findAll("button")).toHaveLength(templates ? 8 : 7);
      expect(settings.findAll("button")[0].text()).toBe("倚梦飞行");
      const choice = settings.get(`button[aria-label="${lastName}"]`);
      expect(choice.attributes("aria-pressed")).toBe("true");
      await choice.trigger("click");
      expect(settings.emitted("select")).toEqual([[theme]]);

      if (templates) {
        const personalChoice = settings.get('button[aria-label="个人主题"]');
        await wrapper.setProps({
          project: { ...project, theme: "", customTemplate: personal },
        });
        expect(wrapper.get('button[aria-label="主题风格"]').text()).toContain(
          "个人主题",
        );
        await settings.setProps({ selected: personal.id });
        expect(personalChoice.attributes("aria-pressed")).toBe("true");
      }
    },
  );

  it("横版倚梦飞行支持配速链、阵容码及攻略表达选项", async () => {
    const project: DojoProject = {
      ...emptyRegular(),
      layout: "cover",
      theme: "builtin-dream-flight",
    };
    const { wrapper } = render(project);
    const speed = wrapper.get('[role="switch"][aria-label="显示配速链"]');
    const qr = wrapper.get('[role="switch"][aria-label="显示阵容码"]');
    expect(speed.attributes("disabled")).toBeUndefined();
    expect(qr.attributes("disabled")).toBeUndefined();
    const optionFor = (label: string) =>
      wrapper.findAll("label").find((item) => item.text().startsWith(label));
    await optionFor("表达方式")!.get("select").setValue("exact");
    await wrapper.get('button[aria-label="御魂配置设置"]').trigger("click");
    await optionFor("御魂套装")!.get("select").setValue("icons");
    expect(wrapper.emitted("change")).toEqual([
      [{ presentation: { ...project.presentation, mode: "exact" } }],
      [{ presentation: { ...project.presentation, suits: "icons" } }],
    ]);

    await wrapper.setProps({
      project: { ...project, theme: "builtin-sakura" },
    });
    expect(
      wrapper
        .get('[role="switch"][aria-label="显示配速链"]')
        .attributes("disabled"),
    ).toBeDefined();
    expect(
      wrapper
        .get('[role="switch"][aria-label="显示阵容码"]')
        .attributes("disabled"),
    ).toBeDefined();
    expect(optionFor("御魂套装")).toBeUndefined();
    expect(optionFor("表达方式")).toBeUndefined();
  });

  it("常规倚梦飞行按篇首、正文和篇末保存设置，切换方向沿用选择", async () => {
    const authorContent = { name: "行旅", bio: "记录通关过程", avatar: "" };
    const project: DojoProject = {
      ...emptyRegular(),
      theme: "builtin-dream-flight",
      regular: { builds: false },
    };
    const { wrapper } = render(project);
    const head = wrapper.get('[role="group"][aria-label="篇首"]');
    const lineup = wrapper.get('[role="group"][aria-label="正文"]');
    const end = wrapper.get('[role="group"][aria-label="篇末"]');
    const toggle = lineup.get("h4 button");
    expect(lineup.findAll("h5").map((h) => h.text())).toEqual([
      "式神配置",
      "说明",
    ]);
    await toggle.trigger("click");
    expect(toggle.attributes("aria-expanded")).toBe("false");
    expect(wrapper.emitted("change")).toBeUndefined();
    await toggle.trigger("click");
    await head.get("h4 button").trigger("click");
    const author = head.get<HTMLInputElement>('input[aria-label="作者信息"]');
    expect(author.element.checked).toBe(false);
    expect(author.element.disabled).toBe(true);
    await head.get('button[aria-label="设置作者信息"]').trigger("click");
    await head.get('button[aria-label="设置题图"]').trigger("click");
    expect(wrapper.emitted("content-settings")).toEqual([
      ["author"],
      ["cover"],
    ]);

    const withAuthor = {
      ...project,
      regular: { ...project.regular, authorContent },
    };
    await wrapper.setProps({ project: withAuthor });
    expect(author.element.checked).toBe(true);
    await head.get('button[aria-expanded="false"]').trigger("click");
    await head
      .get('[role="switch"][aria-label="显示作者简介"]')
      .trigger("click");
    const changes = wrapper.emitted<[Partial<DojoProject>]>("change")!;
    expect(changes[0][0]).toEqual({
      regular: { builds: false, authorContent, authorBio: false },
    });

    const saved = { ...withAuthor, ...changes[0][0], layout: "cover" as const };
    await wrapper.setProps({ project: saved });
    expect(head.find('input[aria-label="前言"]').exists()).toBe(false);
    expect(
      lineup.get<HTMLInputElement>('input[aria-label="御魂配置"]').element
        .checked,
    ).toBe(false);
    expect(
      end.findAll('[role="switch"][aria-label="显示阵容码"]'),
    ).toHaveLength(1);
    expect(
      wrapper.findAll('[role="switch"][aria-label="显示式神名称"]'),
    ).toHaveLength(1);
    const position = end.get<HTMLSelectElement>("select");
    expect(position.element.value).toBe("right");
    await position.setValue("below");
    expect(changes[1][0]).toEqual({
      regular: { ...saved.regular, qrPosition: "below" },
    });

    await wrapper.setProps({ project: { ...saved, theme: "builtin-sakura" } });
    expect(wrapper.find('[role="group"][aria-label="篇首"]').exists()).toBe(
      false,
    );
  });

  it("保存常规攻略文字并恢复预设时保留已写文案和题图", async () => {
    const coverUrl = "https://example.com/cover.webp";
    const project: DojoProject = {
      ...emptyRegular(),
      theme: "builtin-dream-flight",
      regular: { coverUrl, qrPosition: "below" },
    };
    const { wrapper, button } = render(project);
    const preface = wrapper.get<HTMLInputElement>('input[aria-label="前言"]');
    expect(preface.element.checked).toBe(false);
    await wrapper.get('button[aria-label="设置文字"]').trigger("click");
    const dialog = wrapper.get('[role="dialog"]');
    const fields = dialog.findAll("input, textarea");
    await fields[0].setValue("日常速刷");
    await fields[1].setValue("稳定打法");
    await fields[2].setValue("优先满暴\n替代式神见下方");
    await fields[3].setValue("欢迎补充");
    await button("应用").trigger("click");

    const updates = wrapper.emitted<[Partial<DojoProject>]>("change")!;
    const regular = {
      coverUrl,
      prefaceText: "优先满暴\n替代式神见下方",
      footerText: "欢迎补充",
    };
    expect(updates[0][0]).toEqual({
      title: "日常速刷",
      note: "稳定打法",
      regular: { ...regular, qrPosition: "below" },
    });
    const saved = { ...project, ...updates[0][0] };
    await wrapper.setProps({ project: saved });
    expect(preface.element.checked).toBe(true);
    await preface.setValue(false);
    expect(updates[1][0]).toEqual({
      regular: { ...saved.regular, preface: false },
    });

    await button("恢复默认").trigger("click");
    expect({ ...saved, ...updates[2][0] }).toMatchObject({
      title: "日常速刷",
      note: "稳定打法",
      regular,
    });
    expect(updates[2][0].regular).toEqual(regular);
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

  it("倚梦飞行允许已修改阵容继续开关原码", async () => {
    const { wrapper, button } = render({
      ...emptyRegular(),
      theme: "builtin-dream-flight",
      showQr: false,
      entries: [{ ...battle, fingerprint: "source", edited: true }],
    });
    await button("篇末").trigger("click");
    const qr = wrapper.get('[role="switch"][aria-label="显示阵容码"]');
    expect(qr.attributes("disabled")).toBeUndefined();
    await qr.trigger("click");
    expect(wrapper.emitted("change")).toEqual([[{ showQr: true }]]);

    const project = wrapper.props("project");
    await wrapper.setProps({
      project: {
        ...project,
        showQr: true,
        presentation: {
          ...project.presentation,
          rules: { hidden: ["note", "qr"] },
        },
      },
    });
    expect(qr.attributes("aria-checked")).toBe("false");
    await qr.trigger("click");
    expect(wrapper.emitted("change")?.[1]).toMatchObject([
      { showQr: true, presentation: { rules: { hidden: ["note"] } } },
    ]);
  });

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
    await wrapper.setProps({
      project: {
        ...project,
        entries: [{ ...battle, edited: true, fingerprint: "source" }],
      },
    });
    expect(code.element.disabled).toBe(false);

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
    expect(button("思祸").attributes("aria-pressed")).toBe("true");
    await button(pvpThemes[0].name).trigger("click");
    expect(wrapper.emitted("change")).toEqual([
      [{ dojoLayout: "pages" }],
      [expect.objectContaining({ theme: pvpThemes[0].id })],
    ]);
  });
});
