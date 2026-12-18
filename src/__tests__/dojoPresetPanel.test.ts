import { ElSwitch } from "element-plus";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import DojoPresetPanel from "@/components/flow/DojoPresetPanel.vue";
import type { DojoEntry, DojoProject } from "@/types/dojo";
import { emptyDojo, emptyRegular, restoreDojo } from "@/utils/dojoProject";
import { createGuideProject } from "@/utils/guideLab/guideProject";
import { newDojoEntry } from "@/utils/teamEntryEdit";

enableAutoUnmount(afterEach);

vi.mock("@/configs/assetCatalog", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/configs/assetCatalog")>()),
  getAssetDataSource: () => [],
}));

vi.mock("@/utils/linkedTeamArt", () => ({
  linkedTeamTheme: () => ({ art: "" }),
}));

describe("PVP 版式持久化", () => {
  it("新建默认长图，旧项目保持分页，常规项目没有 PVP 版式", () => {
    const project = emptyDojo();
    expect(project.dojoLayout).toBe("long");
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

  it("PVP 画布可切换版式，恢复默认预设保留文案", async () => {
    const project = {
      ...emptyDojo(),
      dojoLayout: undefined,
      title: "道馆攻略",
      note: "本周适用",
    };
    const { wrapper, button } = render(project);
    expect(button("分页").attributes("aria-pressed")).toBe("true");
    await button("长图").trigger("click");
    expect(wrapper.emitted("change")).toEqual([[{ dojoLayout: "long" }]]);

    await button("恢复默认").trigger("click");
    const changes = wrapper.emitted<[Partial<DojoProject>]>("change")!;
    expect(changes[1][0].dojoLayout).toBe("long");
    expect(changes[1][0]).not.toHaveProperty("title");
    expect(changes[1][0]).not.toHaveProperty("note");

    await wrapper.setProps({ project: emptyRegular() });
    expect(button("长图")).toBeUndefined();
    expect(button("分页")).toBeUndefined();
    expect(button("编辑文案")).toBeUndefined();
    expect(button("竖版").attributes("aria-pressed")).toBe("true");
  });

  it("码内说明开关随攻略预设保存，保留其他规则", async () => {
    const project = { ...emptyDojo(), entries: [battle] };
    project.presentation.rules = { bounds: "full", hidden: ["skills"] };
    const { wrapper, button } = render(project);
    const selector = '[role="switch"][aria-label="显示码内说明"]';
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
  it("文字攻略和阵容码共用版式和主题，出图预设不重复提供攻略编辑入口", async () => {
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
        warnings: [],
        matched: 0,
        total: 0,
      },
    });
    expect(wrapper.get('[role="status"]').text()).toContain("1 项阴阳师技能");
    const codeNote = '[role="switch"][aria-label="显示码内说明"]';
    const qr = '[role="switch"][aria-label="显示阵容码"]';
    const speed = '[role="switch"][aria-label="显示配速链"]';
    expect(wrapper.find(codeNote).exists()).toBe(false);
    expect(wrapper.find(qr).exists()).toBe(false);
    expect(wrapper.find(speed).exists()).toBe(false);
    expect(
      wrapper.find('[role="switch"][aria-label="显示式神名称"]').exists(),
    ).toBe(true);

    await button("分页").trigger("click");
    expect(button("编辑攻略")).toBeUndefined();
    expect(button("编辑文案")).toBeUndefined();

    await wrapper.setProps({ project: { ...project, entries: [battle] } });
    expect(button("编辑攻略")).toBeUndefined();
    expect(button("编辑文案")).toBeUndefined();
    expect(wrapper.find(codeNote).exists()).toBe(true);
    expect(wrapper.find(qr).exists()).toBe(true);
    expect(wrapper.find(speed).exists()).toBe(true);
    expect(wrapper.findAll(".themes")).toHaveLength(1);
    const themes = wrapper.get('[aria-label="主题风格"]');
    expect(
      themes.get('[aria-label="花见春笺"]').attributes("aria-pressed"),
    ).toBe("true");
    await themes.get('[aria-label="云岫墨卷"]').trigger("click");
    expect(wrapper.emitted("change")).toEqual([
      [{ dojoLayout: "pages" }],
      [expect.objectContaining({ theme: "builtin-ink" })],
    ]);
  });

  it("切换出图选项不提供文案表单，也不改写既有标题和对局内容", async () => {
    const project = { ...emptyDojo(), title: "翻牌速查", entries: [battle] };
    const { wrapper, button } = render(project);
    expect(button("编辑文案")).toBeUndefined();
    expect(
      wrapper
        .find('textarea, input[type="text"], [aria-haspopup="dialog"]')
        .exists(),
    ).toBe(false);
    await button("分页").trigger("click");
    await button("恢复默认").trigger("click");
    const updates = wrapper.emitted<[Partial<DojoProject>]>("change")!;
    expect(updates).toHaveLength(2);
    for (const [patch] of updates) {
      expect(patch).not.toHaveProperty("entries");
      expect(patch).not.toHaveProperty("title");
    }
    expect(project.entries[0]).toMatchObject({
      speed: "晴明 > 136",
      operation: "锁技能",
    });
  });
});
