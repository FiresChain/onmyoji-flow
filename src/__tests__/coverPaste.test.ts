import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import type LogicFlow from "@logicflow/core";
import ImagePanel from "@/components/flow/panels/ImagePanel.vue";
import {
  destroyLogicFlowInstance,
  setLogicFlowInstance,
} from "@/ts/useLogicFlow";
import { readTeamCodeClipboard } from "@/utils/teamCodeClipboard";
import {
  authorAvatarId,
  coverChangedEvent,
  coverImageId,
} from "@/utils/longSectionCanvas";
import { preparePastedImage } from "@/utils/pastedImageNode";
vi.mock("@/ts/useSafeI18n", () => ({
  useSafeI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("@/utils/pastedImageNode", () => ({
  preparePastedImage: vi.fn(async () => ({
    url: "data:image/webp;base64,AAAA",
    width: 1200,
    height: 450,
  })),
  readImageDataUrl: vi.fn(),
}));

afterEach(() => {
  destroyLogicFlowInstance();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function panel(id = coverImageId) {
  const properties = {
    image:
      id === coverImageId
        ? { url: "theme.webp", fit: "cover", effect: "still" }
        : { url: "", fit: "cover" },
    meta: { longSection: id === coverImageId ? "cover" : "author" },
  };
  const model = () => ({
    id,
    properties,
    getProperties: () => properties,
  });
  let active = model();
  const setProperties = vi.fn(),
    emit = vi.fn();
  setLogicFlowInstance({
    getNodeModelById: () => active,
    setProperties,
    destroy: vi.fn(),
    graphModel: { eventCenter: { emit } },
  } as unknown as LogicFlow);
  const wrapper = mount(ImagePanel, {
    props: { node: active },
    global: {
      stubs: {
        elInput: {
          props: ["modelValue"],
          template: '<input :value="modelValue" />',
        },
        elButton: { template: "<button><slot /></button>" },
        elSelect: true,
        elOption: true,
      },
    },
  });
  return {
    wrapper,
    emit,
    setProperties,
    pasteCover: () => {
      const button = wrapper
        .findAll("button")
        .find((button) => button.text() === "flow.image.pasteCover");
      if (!button) throw new Error("Missing cover paste button");
      return button.trigger("click");
    },
    replace: () => {
      active = model();
    },
  };
}

it("只在替换头图时读取图片，不读取附带的文本，原有码导入仍优先识别阵容码", async () => {
  const getType = vi.fn(async (type: string) =>
    type === "image/png"
      ? new Blob(["picture"], { type })
      : { text: async () => "#TA#team-code" },
  );
  const read = vi.fn(async () => [
    { types: ["text/plain", "image/png"], getType },
  ]);
  vi.stubGlobal("navigator", { clipboard: { read } });
  const { wrapper, emit, setProperties, pasteCover } = panel();
  try {
    expect(read).not.toHaveBeenCalled();
    await pasteCover();
    await flushPromises();
    expect(getType.mock.calls).toEqual([["image/png"]]);
    const [id, next] = setProperties.mock.calls[0];
    expect(id).toBe(coverImageId);
    expect(next).not.toHaveProperty("url");
    expect(next.image).toEqual({
      url: "data:image/webp;base64,AAAA",
      fit: "cover",
      effect: "still",
    });
    expect(emit).toHaveBeenCalledWith(coverChangedEvent, expect.anything());
    expect(await readTeamCodeClipboard()).toBe("#TA#team-code");
  } finally {
    wrapper.unmount();
  }
});

it("旧画布读图完成时同 ID 已指向新模型，不写入新画布", async () => {
  let finish!: (image: Blob) => void;
  const pending = new Promise<Blob>((resolve) => (finish = resolve));
  vi.stubGlobal("navigator", {
    clipboard: {
      read: async () => [{ types: ["image/png"], getType: () => pending }],
    },
  });
  const { wrapper, emit, setProperties, replace, pasteCover } = panel();
  try {
    await pasteCover();
    await flushPromises();
    replace();
    finish(new Blob(["old"], { type: "image/png" }));
    await flushPromises();
    expect(setProperties).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  } finally {
    wrapper.unmount();
  }
});

it("作者头像直接接收粘贴的图片，预览图像且不在链接输入框显示内嵌地址", async () => {
  const file = new File(["avatar"], "avatar.png", { type: "image/png" });
  const paste = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(paste, "clipboardData", { value: { files: [file] } });
  const { wrapper, emit, setProperties } = panel(authorAvatarId);
  try {
    const urlInput = wrapper.get<HTMLInputElement>(
      'input[aria-label="flow.image.authorAvatarUrl"]',
    );
    urlInput.element.dispatchEvent(paste);
    await flushPromises();
    expect(paste.defaultPrevented).toBe(true);
    expect(preparePastedImage).toHaveBeenCalledWith(file);
    expect(setProperties).toHaveBeenCalledWith(authorAvatarId, {
      image: { url: "data:image/webp;base64,AAAA", fit: "cover" },
      meta: { longSection: "author" },
    });
    expect(emit).toHaveBeenCalledWith(coverChangedEvent, expect.anything());
    expect(wrapper.get("img").attributes("src")).toBe(
      "data:image/webp;base64,AAAA",
    );
    expect(urlInput.element.value).toBe("");
  } finally {
    wrapper.unmount();
  }
});
