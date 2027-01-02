import { expect, it, vi } from "vitest";
import { ref } from "vue";
import { downloadThemeImage, useThemeSource } from "@/utils/themeTransfer";

it("预览与画布共用一次请求，未知大小不报百分比，旧请求完成不覆盖新图", async () => {
  const url = "/theme-art/v1/test/cover.webp";
  let xhr: XMLHttpRequest;
  const send = vi.fn();
  vi.stubGlobal(
    "XMLHttpRequest",
    class {
      constructor() {
        xhr = this as unknown as XMLHttpRequest;
      }
      status = 200;
      response = new Blob(["x"], { type: "image/webp" });
      open() {}
      send = send;
      getResponseHeader() {
        return null;
      }
    },
  );
  const clock = vi.spyOn(performance, "now").mockReturnValue(0);
  try {
    const onProgress = vi.fn();
    const first = downloadThemeImage(url, onProgress);
    const second = downloadThemeImage(url, vi.fn());
    const source = ref(url);
    const display = useThemeSource(source);
    const live = useThemeSource(ref(url));
    expect(send).toHaveBeenCalledTimes(1);
    clock.mockReturnValue(250);
    xhr!.onprogress!(new ProgressEvent("progress", { loaded: 1000 }));
    expect(onProgress).toHaveBeenLastCalledWith({
      loaded: 1000,
      total: 0,
      rate: 4,
    });
    clock.mockReturnValue(500);
    xhr!.onprogress!(
      new ProgressEvent("progress", {
        loaded: 2500,
        total: 5000,
        lengthComputable: true,
      }),
    );
    expect(onProgress).toHaveBeenLastCalledWith({
      loaded: 2500,
      total: 5000,
      rate: 6,
    });
    source.value = "custom.webp";
    xhr!.onload!(new ProgressEvent("load"));
    await Promise.all([first, second]);
    expect(live.value).toBe("data:image/webp;base64,eA==");
    expect(display.value).toBe("custom.webp");
  } finally {
    clock.mockRestore();
    vi.unstubAllGlobals();
  }
});
