import { afterEach, describe, expect, it, vi } from "vitest";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import DojoInputs from "@/components/templates/DojoInputs.vue";

enableAutoUnmount(afterEach);

const picture = (name: string) => new File([], name, { type: "image/png" });

function transferEvent(type: "dragover" | "drop" | "paste", data: object) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(
    event,
    type === "paste" ? "clipboardData" : "dataTransfer",
    {
      value: type === "paste" ? { getData: () => "", ...data } : data,
    },
  );
  return event;
}

describe("DojoInputs", () => {
  const render = () =>
    mount(DojoInputs, {
      attachTo: document.body,
      props: { disabled: false, configCount: 0, battleCount: 2 },
    });

  it("opens the file picker for either group and sends new files to that group", async () => {
    const wrapper = render();
    const [config, battle] = wrapper.findAll("button");
    const picker = wrapper.get<HTMLInputElement>("input[type=file]");
    const open = vi.spyOn(picker.element, "click").mockImplementation(() => {});
    expect(config.text()).toContain("配置码");
    expect(config.text()).toContain("已选 0 张");
    expect(battle.text()).toContain("翻牌码");
    expect(battle.text()).toContain("已选 2 张");
    expect(battle.text()).toContain("追加图片");
    expect(picker.element.multiple).toBe(true);

    const configs = [picture("配置一.png"), picture("配置二.png")];
    await config.trigger("click");
    Object.defineProperty(picker.element, "files", {
      configurable: true,
      value: configs,
    });
    await picker.trigger("change");

    const extra = picture("翻牌补充.png");
    await battle.trigger("click");
    Object.defineProperty(picker.element, "files", { value: [extra] });
    await picker.trigger("change");
    expect(open).toHaveBeenCalledTimes(2);
    expect(wrapper.emitted("files")).toEqual([
      ["config", configs],
      ["battle", [extra]],
    ]);
  });

  it("routes a drop to its own group and prevents browser file navigation", async () => {
    const wrapper = render();
    const battle = wrapper.findAll("button")[1];
    const screenshot = picture("翻牌.png");
    const data = { types: ["Files"], files: [screenshot], dropEffect: "none" };
    await battle.trigger("dragover", { dataTransfer: data });
    expect(battle.classes()).toContain("is-dragging");
    expect(data.dropEffect).toBe("copy");

    const event = transferEvent("drop", data);
    battle.element.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(wrapper.emitted("files")).toEqual([["battle", [screenshot]]]);
  });

  it("routes pasted images and team codes to the focused box and lets ordinary text bubble", () => {
    const wrapper = render();
    const [config, battle] = wrapper.findAll("button");
    const outerPaste = vi.fn();
    wrapper.element.addEventListener("paste", outerPaste);
    const screenshot = picture("剪贴板图片.png");
    const item = {
      kind: "file",
      type: screenshot.type,
      getAsFile: () => screenshot,
    };

    battle.element.focus();
    const imageWithBothSources = transferEvent("paste", {
      files: [screenshot],
      items: [item],
    });
    document.activeElement?.dispatchEvent(imageWithBothSources);
    expect(imageWithBothSources.defaultPrevented).toBe(true);

    config.element.focus();
    document.activeElement?.dispatchEvent(
      transferEvent("paste", { items: [item] }),
    );
    const code = transferEvent("paste", { getData: () => "  #TA#example  " });
    document.activeElement?.dispatchEvent(code);
    expect(code.defaultPrevented).toBe(true);
    expect(wrapper.emitted("code")).toEqual([["config", "#TA#example"]]);

    const text = transferEvent("paste", { getData: () => "其他文字" });
    document.activeElement?.dispatchEvent(text);
    expect(text.defaultPrevented).toBe(false);
    expect(outerPaste).toHaveBeenCalledExactlyOnceWith(text);
    expect(wrapper.emitted("files")).toEqual([
      ["battle", [screenshot]],
      ["config", [screenshot]],
    ]);
  });

  it("blocks both pickers and file drops while disabled", async () => {
    const wrapper = render();
    await wrapper.setProps({ disabled: true });
    const [config, battle] = wrapper.findAll("button");
    expect(config.element.disabled).toBe(true);
    expect(battle.element.disabled).toBe(true);

    const event = transferEvent("drop", { files: [picture("配置.png")] });
    config.element.dispatchEvent(event);
    expect(wrapper.emitted("files")).toBeUndefined();
  });
});
