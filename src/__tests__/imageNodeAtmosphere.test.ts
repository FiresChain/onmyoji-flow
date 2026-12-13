import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, nextTick } from "vue";
import type LogicFlow from "@logicflow/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import ImageNode from "@/components/flow/nodes/common/ImageNode.vue";
import ImagePanel from "@/components/flow/panels/ImagePanel.vue";
import {
  destroyLogicFlowInstance,
  setLogicFlowInstance,
} from "@/ts/useLogicFlow";

function mountImage(properties: Record<string, unknown>) {
  const node = { id: "test-image", properties };
  let onChange: (payload: typeof node) => void;
  const eventCenter = {
    on: (_name: string, handler: typeof onChange) => {
      onChange = handler;
    },
    off: vi.fn(),
  };
  const wrapper = mount(ImageNode, {
    global: {
      provide: { getNode: () => node, getGraph: () => ({ eventCenter }) },
    },
  });
  return {
    wrapper,
    update: async (properties: Record<string, unknown>) => {
      onChange({ id: node.id, properties });
      await nextTick();
    },
  };
}

describe("image node illustration effects", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the artwork framed and decorated when replaced, ignoring unsupported effects and QR effects", async () => {
    const image = { url: "old.webp", fit: "cover", effect: "moon" };
    const { wrapper, update } = mountImage({ image });
    try {
      await nextTick();
      expect(wrapper.classes()).toContain("illustrated-image");
      expect(wrapper.element.style.borderWidth).toBe("0px");
      expect(wrapper.get("img").element.style.objectFit).toBe("cover");
      expect(wrapper.get(".image-atmosphere").attributes("aria-hidden")).toBe(
        "true",
      );

      await update({ image: { ...image, url: "new.webp" } });
      expect(wrapper.get("img").attributes("src")).toBe("new.webp");
      expect(wrapper.find(".image-atmosphere").exists()).toBe(true);

      await update({ image: { ...image, effect: "still" } });
      expect(wrapper.classes()).toContain("illustrated-image");
      expect(wrapper.element.style.borderWidth).toBe("0px");
      expect(wrapper.element.style.background).toBe("transparent");
      expect(wrapper.find(".image-atmosphere").exists()).toBe(false);

      await update({ image: { ...image, effect: "unknown" } });
      expect(wrapper.classes()).not.toContain("illustrated-image");
      expect(wrapper.get("img").attributes("src")).toBe("old.webp");
      expect(wrapper.find(".image-atmosphere").exists()).toBe(false);

      await update({ templateBinding: { kind: "teamQr" }, image });
      expect(wrapper.classes()).toContain("team-qr");
      expect(wrapper.find(".image-atmosphere").exists()).toBe(false);
    } finally {
      wrapper.unmount();
    }
  });

  it("keeps static decorations when live motion is reduced", async () => {
    const cancel = vi.fn();
    const animate = vi.fn(() => ({ cancel }));
    const preference = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal("matchMedia", () => preference);
    Object.defineProperty(SVGElement.prototype, "animate", {
      configurable: true,
      value: animate,
    });
    const { wrapper } = mountImage({
      image: { url: "title.webp", fit: "cover", effect: "sakura" },
    });
    try {
      await flushPromises();
      const decoration = wrapper.get(".image-atmosphere");
      const staticMarkup = decoration.html();
      expect(animate).toHaveBeenCalledTimes(decoration.findAll("svg").length);

      preference.matches = true;
      preference.dispatchEvent(new Event("change"));
      expect(cancel).toHaveBeenCalledTimes(animate.mock.calls.length);
      expect(decoration.html()).toBe(staticMarkup);
    } finally {
      wrapper.unmount();
      Reflect.deleteProperty(SVGElement.prototype, "animate");
    }
  });

  it("writes the selected illustration effect to image settings and hides the control for QR codes", async () => {
    const setProperties = vi.fn();
    setLogicFlowInstance({
      setProperties,
      destroy: vi.fn(),
    } as unknown as LogicFlow);
    const image = { url: "original.webp", fit: "cover" };
    const node = {
      id: "title",
      properties: { image, style: { width: 1080, height: 350 } },
    };
    const wrapper = mount(ImagePanel, {
      props: { node },
      global: {
        stubs: {
          elInput: true,
          elInputNumber: true,
          elSelect: defineComponent({
            props: ["modelValue"],
            emits: ["change"],
            template: `<select :value="modelValue" @change="$emit('change', $event.target.value)"><slot /></select>`,
          }),
          elOption: defineComponent({
            props: ["label", "value"],
            template: `<option :value="value">{{ label }}</option>`,
          }),
        },
      },
    });
    try {
      const select = wrapper.get<HTMLSelectElement>("select[aria-label]");
      expect(select.element.value).toBe("plain");
      expect(
        Array.from(select.element.options, (option) => option.value),
      ).toEqual([
        "plain",
        "still",
        "moon",
        "sakura",
        "ink",
        "palace",
        "white",
        "pulse",
      ]);

      await select.setValue("still");
      expect(setProperties).toHaveBeenCalledTimes(1);
      const [id, updated] = setProperties.mock.lastCall;
      expect(id).toBe(node.id);
      expect(updated.image).toEqual({ ...image, effect: "still" });
      expect(updated.style).toMatchObject({ width: 1080, height: 350 });
      expect(updated).not.toHaveProperty("effect");

      await wrapper.setProps({ node: { ...node, properties: updated } });
      expect(select.element.value).toBe("still");
      await select.setValue("plain");
      expect(setProperties.mock.lastCall[1].image).toEqual(image);

      await wrapper.setProps({
        node: {
          ...node,
          properties: {
            ...node.properties,
            templateBinding: { kind: "teamQr" },
          },
        },
      });
      expect(wrapper.find("select[aria-label]").exists()).toBe(false);
    } finally {
      wrapper.unmount();
      destroyLogicFlowInstance();
    }
  });
});
