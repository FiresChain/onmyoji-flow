import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import TrialFieldEditor from "@/components/templates/TrialFieldEditor.vue";
import type { GraphNode } from "@/ts/schema";
import type { TrialFieldEntry, TrialFieldPatch } from "@/types/templateTrial";

const entry: TrialFieldEntry = {
  id: "s1-sets",
  slot: 1,
  field: "sets",
  label: "御魂套装",
  original: "狂骨\n鬼灵歌伎",
  value: "狂歌",
  editable: true,
  visible: true,
  linked: 1,
};

const node: GraphNode = {
  id: entry.id,
  type: "textNode",
  properties: {
    style: { width: 160, height: 32 },
    templateBinding: { kind: "display", field: "sets", slot: 1 },
  },
};

describe("TrialFieldEditor", () => {
  it("updates the comparison, keeps focus during IME input and preserves the source binding", async () => {
    const fixture = document.createElement("div");
    document.body.append(fixture);
    const wrapper = mount(TrialFieldEditor, {
      attachTo: fixture,
      props: {
        entry,
        node,
        mode: "suggested",
        onChange: ({ binding }: TrialFieldPatch): void => {
          if (binding?.kind !== "display") return;
          const value = binding.format === "original" ? entry.original : "狂歌";
          void wrapper.setProps({
            entry: {
              ...entry,
              value: `${binding.prefix ?? ""}${value}${binding.suffix ?? ""}`,
            },
            node: {
              ...node,
              properties: { ...node.properties, templateBinding: binding },
            },
          });
        },
      },
    });

    try {
      const compare = wrapper.get('[aria-label="原码和成图对照"]');
      expect(compare.get("dd").text()).toBe(entry.original);
      expect(compare.get(".current-value dd").text()).toBe(entry.value);
      const formats = wrapper.get('[aria-label="文字表达"]');
      expect(formats.findAll("button").map((button) => button.text())).toEqual([
        "随模板",
        "全名",
        "简称",
      ]);
      await formats.findAll("button")[1].trigger("click");
      expect(formats.get('[aria-pressed="true"]').text()).toBe("全名");

      const prefix = wrapper.get<HTMLTextAreaElement>("textarea");
      prefix.element.focus();
      await prefix.trigger("compositionstart");
      prefix.element.value = "yuhun";
      await prefix.trigger("input");
      expect(wrapper.emitted("change")).toHaveLength(1);

      prefix.element.value = "御魂：";
      await prefix.trigger("compositionend");
      expect(document.activeElement).toBe(prefix.element);
      expect(compare.get(".current-value dd").text()).toBe(
        `御魂：${entry.original}`,
      );
      expect(compare.get("dd").text()).toBe(entry.original);
      expect(wrapper.emitted("change")?.[1]).toEqual([
        {
          binding: {
            kind: "display",
            field: "sets",
            slot: 1,
            format: "original",
            prefix: "御魂：",
          },
        },
      ]);

      await prefix.setValue("🍃".repeat(26));
      expect(prefix.element.value).toBe("🍃".repeat(24));
      expect(compare.get(".current-value dd").text()).toContain(
        "🍃".repeat(24),
      );
    } finally {
      wrapper.unmount();
      fixture.remove();
    }
  });

  it("reports hidden reasons and offers only applicable display choices", async () => {
    const speed = {
      ...entry,
      field: "speedChain",
      visible: false,
      reason: "当前模板隐藏配速",
    };
    const speedNode: GraphNode = {
      ...node,
      properties: {
        ...node.properties,
        templateBinding: { kind: "display", field: "speedChain" },
      },
    };
    const wrapper = mount(TrialFieldEditor, {
      props: { entry: speed, node: speedNode, mode: "original" },
    });
    const formats = wrapper.get<HTMLFieldSetElement>('[aria-label="文字表达"]');
    expect(formats.element.disabled).toBe(true);
    expect(formats.get('[aria-pressed="true"]').text()).toBe("原始");
    expect(wrapper.get(".current-value").text()).toBe(
      "当前成图未显示当前模板隐藏配速",
    );
    expect(wrapper.text()).not.toContain("狂歌");

    await wrapper.setProps({ mode: "suggested" });
    expect(formats.element.disabled).toBe(false);
    await formats
      .findAll("button")
      .find((button) => button.text() === "攻略建议")!
      .trigger("click");
    expect(wrapper.emitted("change")).toEqual([
      [
        {
          binding: {
            kind: "display",
            field: "speedChain",
            format: "suggested",
          },
        },
      ],
    ]);
    wrapper.unmount();
  });

  it("edits text fallback and appearance and keeps synchronization explicit", async () => {
    const wrapper = mount(TrialFieldEditor, {
      props: {
        entry,
        node: {
          ...node,
          properties: {
            ...node.properties,
            templateBinding: { kind: "text", field: "teamDescription" },
          },
        },
        mode: "suggested",
        repeat: true,
        canSync: 2,
        canReset: true,
      },
    });
    expect(wrapper.findAll("textarea")).toHaveLength(1);
    await wrapper.get("textarea").setValue("暂无攻略说明");
    const size = wrapper.get('input[type="number"]');
    await size.setValue("301");
    await size.setValue("24");
    await wrapper.get('[aria-label="自选文字颜色"]').setValue("#334c9b");
    await wrapper.get('input[type="checkbox"]').setValue(true);
    const [horizontal, vertical] = wrapper.findAll("select");
    await horizontal.setValue("center");
    await vertical.setValue("bottom");
    expect(wrapper.emitted("change")).toEqual([
      [
        {
          binding: {
            kind: "text",
            field: "teamDescription",
            emptyText: "暂无攻略说明",
          },
        },
      ],
      [{ fontSize: 24 }],
      [{ color: "#334c9b" }],
      [{ fontWeight: 700 }],
      [{ align: "center" }],
      [{ verticalAlign: "bottom" }],
    ]);
    expect(wrapper.get(".repeat-note").text()).toContain("整组式神");
    expect(wrapper.emitted("sync")).toBeUndefined();
    const actions = wrapper.findAll(".editor-actions button");
    expect(actions[0].text()).toBe("应用到另外 2 处相同字段");
    await actions[0].trigger("click");
    await actions[1].trigger("click");
    await wrapper.get('[aria-label="返回字段"]').trigger("click");
    expect(wrapper.emitted("sync")).toHaveLength(1);
    expect(wrapper.emitted("reset")).toHaveLength(1);
    expect(wrapper.emitted("back")).toHaveLength(1);

    const icon = "data:image/png;base64,iVBORw0KGgo=";
    await wrapper.setProps({
      entry: { ...entry, editable: false, icon },
      node: undefined,
    });
    expect(wrapper.text()).toContain("只读");
    expect(wrapper.findAll("button")).toHaveLength(1);
    expect(wrapper.find("textarea").exists()).toBe(false);
    expect(wrapper.get(".current-value img").attributes("src")).toBe(icon);
    wrapper.unmount();
  });
});
