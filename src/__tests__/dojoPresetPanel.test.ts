import { ElButton, ElDialog, ElSwitch } from "element-plus";
import {
  DOMWrapper,
  enableAutoUnmount,
  flushPromises,
  mount,
} from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import DojoPresetPanel from "@/components/flow/DojoPresetPanel.vue";
import type { DojoEntry, DojoProject } from "@/types/dojo";
import { emptyDojo, emptyRegular, restoreDojo } from "@/utils/dojoProject";

enableAutoUnmount(afterEach);

vi.mock("@/utils/linkedTeamArt", () => ({
  linkedTeamTheme: () => ({ art: "" }),
}));

describe("道馆版式持久化", () => {
  it("新建默认长图，旧项目保持分页，常规项目没有道馆版式", () => {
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
        components: { ElButton, ElDialog, ElSwitch },
      },
    });
    const button = (label: string) =>
      wrapper.findAll("button").find((item) => item.text() === label)!;
    const editCopy = async () => {
      await button("编辑文案").trigger("click");
      await flushPromises();
      return new DOMWrapper(document.body).get('[role="dialog"]');
    };
    return { wrapper, button, editCopy };
  };

  it("仅在道馆展示版式和文案按钮，恢复默认预设保留文案", async () => {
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

  const config: DojoEntry = {
    id: "config",
    role: "config",
    title: "御魂配置",
    source: {},
  };
  const battle: DojoEntry = {
    id: "battle",
    role: "battle",
    title: "先手队",
    speed: "晴明 > 136",
    operation: "锁技能",
    source: {},
  };
  const auto: DojoEntry = {
    id: "auto",
    role: "battle",
    title: "中速队",
    source: {},
  };

  it("一次保存标题、前言和翻牌文案，保留未经编辑的来源和默认值", async () => {
    const { wrapper, editCopy } = render({
      ...emptyDojo(),
      entries: [config, battle, auto],
    });
    expect(wrapper.find("fieldset").exists()).toBe(false);
    const dialog = await editCopy();
    expect(dialog.findAll("legend").map((legend) => legend.text())).toEqual([
      "先手队",
      "中速队",
    ]);
    await dialog.get("input").setValue("  道馆翻牌攻略  ");
    await dialog.get("textarea").setValue("按配置码调整");
    const [first, second] = dialog.findAll("fieldset");
    await first.get("input").setValue("先手");
    await first.get("textarea").setValue("");
    await first.get("button").trigger("click");
    await second.get("input").setValue("中速");
    expect(battle.speed).toBe("晴明 > 136");
    expect(wrapper.emitted("change")).toBeUndefined();

    await dialog.get(".el-button--primary").trigger("click");
    const updates = wrapper.emitted<[Partial<DojoProject>]>("change")!;
    expect(updates).toHaveLength(1);
    const [patch] = updates[0];
    expect(patch).toMatchObject({
      title: "道馆翻牌攻略",
      note: "按配置码调整",
      entries: [
        config,
        { id: "battle", scene: "先手", operation: "" },
        {
          id: "auto",
          scene: "中速",
        },
      ],
    });
    expect(patch.entries?.map(({ id }) => id)).toEqual([
      "config",
      "battle",
      "auto",
    ]);
    const originals = wrapper.props("project").entries;
    expect(patch.entries?.[0]).toBe(originals[0]);
    expect(patch.entries?.[1].source).toBe(originals[1].source);
    expect(patch.entries?.[1].speed).toBeUndefined();
    expect(patch.entries?.[2]).not.toHaveProperty("operation");
    expect(patch.entries?.[2]).not.toHaveProperty("speed");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("取消、项目替换和批量导入均丢弃当前文案草稿", async () => {
    const project = { ...emptyDojo(), entries: [battle, auto] };
    const { wrapper, editCopy } = render(project);
    const initial = await editCopy();
    await initial.get("input").setValue("取消编辑");
    await initial.get(".el-dialog__footer .el-button").trigger("click");
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    const original = await editCopy();
    await original.get("input").setValue("旧草稿");
    await wrapper.setProps({
      project: { ...project, entries: [auto, battle] },
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    const reordered = await editCopy();
    expect(reordered.findAll("legend").map((legend) => legend.text())).toEqual([
      "中速队",
      "先手队",
    ]);
    await wrapper.setProps({ disabled: true });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(wrapper.emitted("change")).toBeUndefined();
  });
});
