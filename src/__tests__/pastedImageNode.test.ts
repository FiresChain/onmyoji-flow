import LogicFlow from "@logicflow/core";
import { register } from "@logicflow/vue-node-registry";
import { afterEach, describe, expect, it, vi } from "vitest";
import ImageNode from "@/components/flow/nodes/common/ImageNode.vue";
import { insertPastedImage, preparePastedImage } from "@/utils/pastedImageNode";

const smallPng =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jhKoAAAAASUVORK5CYII=";
const pngUrl = `data:image/png;base64,${smallPng}`;

function makeImageFile() {
  return new File(
    [Uint8Array.from(atob(smallPng), (c) => c.charCodeAt(0))],
    "clipboard.png",
    {
      type: "image/png",
    },
  );
}

function mockImageLoad(width: number, height: number) {
  const createObjectURL = vi.fn(() => "blob:clipboard-image");
  const revokeObjectURL = vi.fn();
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    },
  );
  vi.stubGlobal(
    "Image",
    class {
      naturalWidth = width;
      naturalHeight = height;
      onload?: () => void;
      onerror?: () => void;

      set src(url: string) {
        if (url === "blob:clipboard-image" && width && height) this.onload?.();
        else this.onerror?.();
      }
    },
  );
  return { createObjectURL, revokeObjectURL };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("pasted canvas images", () => {
  it("retains small images as durable data URLs and revokes the preview URL", async () => {
    const { createObjectURL, revokeObjectURL } = mockImageLoad(1, 1);
    const file = makeImageFile();
    await expect(preparePastedImage(file)).resolves.toEqual({
      url: pngUrl,
      width: 1,
      height: 1,
    });
    expect(createObjectURL).toHaveBeenCalledWith(file);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:clipboard-image");
  });

  it("releases the local decoding URL when the browser rejects the image", async () => {
    const { revokeObjectURL } = mockImageLoad(0, 0);
    await expect(preparePastedImage(makeImageFile())).rejects.toThrow(
      "无法读取剪贴板图片",
    );
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:clipboard-image");
  });

  it("scales large images in proportion and retries when their encoded size is too large", async () => {
    mockImageLoad(8000, 4000);
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementationOnce((callback) =>
        callback(
          new Blob([new Uint8Array(520 * 1024)], { type: "image/webp" }),
        ),
      )
      .mockImplementationOnce((callback) =>
        callback(new Blob(["compact"], { type: "image/webp" })),
      );

    await expect(preparePastedImage(makeImageFile())).resolves.toEqual({
      url: `data:image/webp;base64,${btoa("compact")}`,
      width: 8000,
      height: 4000,
    });
    expect(drawImage).toHaveBeenNthCalledWith(
      1,
      expect.any(Image),
      0,
      0,
      2048,
      1024,
    );
    expect(drawImage).toHaveBeenNthCalledWith(
      2,
      expect.any(Image),
      0,
      0,
      1536,
      768,
    );
  });

  it("adds a separate draggable image at the transformed center and restores it from graph JSON", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const lf = new LogicFlow({ container, width: 800, height: 600 });
    try {
      vi.spyOn(lf.container, "getBoundingClientRect").mockReturnValue(
        new DOMRect(100, 70, 800, 600),
      );
      register({ type: "imageNode", component: ImageNode }, lf);
      lf.render({
        nodes: [{ id: "existing", type: "rect", x: 10, y: 30 }],
        edges: [],
      });
      lf.zoom(2);
      lf.translate(80, -20);

      const image = { url: pngUrl, width: 1200, height: 600 };
      const first = insertPastedImage(lf, image);
      const second = insertPastedImage(lf, image, 1);
      expect(first).toMatchObject({
        x: 160,
        y: 160,
        width: 300,
        height: 150,
        draggable: true,
      });
      expect(second).toMatchObject({ x: 172, y: 172 });
      expect(first.id).not.toBe(second.id);

      first.moveTo(220, 190);
      const graph = JSON.parse(JSON.stringify(lf.getGraphRawData()));
      lf.render(graph);

      expect(lf.getGraphRawData().nodes).toMatchObject([
        { id: "existing", type: "rect", x: 10, y: 30 },
        {
          id: first.id,
          type: "imageNode",
          x: 220,
          y: 190,
          properties: {
            image: { url: pngUrl, fit: "contain" },
            style: { width: 300, height: 150 },
          },
        },
        { id: second.id, type: "imageNode" },
      ]);
      expect(lf.getNodeDataById(first.id)?.properties).not.toHaveProperty(
        "templateBinding",
      );
    } finally {
      lf.destroy();
      container.remove();
    }
  });
});
