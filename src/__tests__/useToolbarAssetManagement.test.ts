import { beforeEach, describe, expect, it, vi } from "vitest";
import { useToolbarAssetManagement } from "@/components/composables/useToolbarAssetManagement";
import {
  createCustomAssetFromFile,
  deleteCustomAsset,
  listCustomAssets,
  subscribeCustomAssetStore,
  type CustomAssetItem,
} from "@/utils/customAssets";

vi.mock("@/types/nodeTypes", () => ({
  ASSET_LIBRARIES: [
    { id: "shikigami", label: "式神" },
    { id: "yuhun", label: "御魂" },
  ],
}));

vi.mock("@/utils/customAssets", () => ({
  createCustomAssetFromFile: vi.fn(),
  deleteCustomAsset: vi.fn(),
  listCustomAssets: vi.fn(),
  subscribeCustomAssetStore: vi.fn(),
}));

interface ToolbarAssetTestContext {
  state: {
    showAssetManagerDialog: boolean;
  };
  showMessage: ReturnType<typeof vi.fn>;
  composable: ReturnType<typeof useToolbarAssetManagement>;
}

const createContext = (): ToolbarAssetTestContext => {
  const state = {
    showAssetManagerDialog: false,
  };
  const showMessage = vi.fn();

  const composable = useToolbarAssetManagement({
    state,
    showMessage,
  });

  return {
    state,
    showMessage,
    composable,
  };
};

const shikigamiAsset: CustomAssetItem = {
  id: "a1",
  name: "阿修罗",
  avatar: "/a.png",
  library: "shikigami",
  __userAsset: true,
  createdAt: "2026-01-01T00:00:00.000Z",
};

describe("useToolbarAssetManagement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listCustomAssets).mockImplementation((library) =>
      library === "shikigami" ? [shikigamiAsset] : [],
    );
  });

  it("shows saved assets and reflects changes made while the manager is mounted", () => {
    const unsubscribe = vi.fn();
    vi.mocked(subscribeCustomAssetStore).mockReturnValue(unsubscribe);
    const { composable, state } = createContext();
    composable.mountAssetManagement();
    composable.openAssetManager();
    expect(state.showAssetManagerDialog).toBe(true);
    expect(composable.getManagedAssets("shikigami")).toEqual([shikigamiAsset]);

    const newAsset = { ...shikigamiAsset, id: "a2", name: "玉藻前" };
    vi.mocked(listCustomAssets).mockImplementation((library) =>
      library === "shikigami" ? [shikigamiAsset, newAsset] : [],
    );
    const [onAssetStoreChange] = vi.mocked(subscribeCustomAssetStore).mock
      .lastCall!;
    onAssetStoreChange();
    expect(composable.getManagedAssets("shikigami")).toEqual([
      shikigamiAsset,
      newAsset,
    ]);

    composable.disposeAssetManagement();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it("handleAssetManagerUpload keeps upload-success behavior", async () => {
    vi.mocked(createCustomAssetFromFile).mockResolvedValue(undefined as never);
    const context = createContext();
    const file = new File(["asset"], "asset.png", { type: "image/png" });
    const target = {
      files: [file],
      value: "selected",
    } as unknown as HTMLInputElement;

    await context.composable.handleAssetManagerUpload({
      target,
    } as unknown as Event);

    expect(createCustomAssetFromFile).toHaveBeenCalledWith("shikigami", file);
    expect(context.showMessage).toHaveBeenCalledWith("success", "素材上传成功");
    expect(target.value).toBe("");
  });

  it("handleAssetManagerUpload keeps upload-error behavior", async () => {
    vi.mocked(createCustomAssetFromFile).mockRejectedValue(
      new Error("upload fail"),
    );
    const context = createContext();
    const file = new File(["asset"], "asset.png", { type: "image/png" });
    const target = {
      files: [file],
      value: "selected",
    } as unknown as HTMLInputElement;

    await context.composable.handleAssetManagerUpload({
      target,
    } as unknown as Event);

    expect(context.showMessage).toHaveBeenCalledWith("error", "素材上传失败");
    expect(target.value).toBe("");
  });

  it("removes the selected asset while keeping other assets visible", () => {
    const otherAsset = { ...shikigamiAsset, id: "a2", name: "玉藻前" };
    let library = [shikigamiAsset, otherAsset];
    vi.mocked(listCustomAssets).mockImplementation((id) =>
      id === "shikigami" ? library : [],
    );
    vi.mocked(deleteCustomAsset).mockImplementation((id, item) => {
      expect(id).toBe("shikigami");
      expect(item).toEqual(shikigamiAsset);
      library = [otherAsset];
    });
    const { composable } = createContext();
    composable.openAssetManager();

    composable.removeManagedAsset("shikigami", shikigamiAsset);

    expect(composable.getManagedAssets("shikigami")).toEqual([otherAsset]);
  });
});
