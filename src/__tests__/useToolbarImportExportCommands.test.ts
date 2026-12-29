import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { reactive, ref } from "vue";
import { useToolbarImportExportCommands } from "@/components/composables/useToolbarImportExportCommands";
import { DefaultNodeStyle, type GraphDocument } from "@/ts/schema";
import { getLogicFlowInstance } from "@/ts/useLogicFlow";
import {
  convertTeamCodeToRootDocument,
  decodeTeamCodeFromQrImage,
  fetchTeamCodeImportSource,
} from "@/utils/teamCodeService";

const OriginalFileReader = globalThis.FileReader;
const OriginalImage = globalThis.Image;
const OriginalClipboard = globalThis.navigator.clipboard;

vi.mock("@/utils/teamCodeService", () => ({
  convertTeamCodeToRootDocument: vi.fn(),
  decodeTeamCodeFromQrImage: vi.fn(),
  fetchTeamCodeImportSource: vi.fn(),
}));

vi.mock("@/ts/useLogicFlow", async () => {
  const actual =
    await vi.importActual<typeof import("@/ts/useLogicFlow")>(
      "@/ts/useLogicFlow",
    );
  return {
    ...actual,
    getLogicFlowInstance: vi.fn(),
  };
});

const snapshotFlow = (nodes: GraphDocument["nodes"]) => ({
  getSnapshotBase64: async () => "data:image/png;base64,snapshot",
  graphModel: { nodes },
});

vi.mock("@/utils/withSnapshotGraph", () => ({
  withSnapshotGraph: (
    graph: GraphDocument,
    capture: (lf: ReturnType<typeof snapshotFlow>) => Promise<unknown>,
  ) => capture(snapshotFlow(graph.nodes)),
}));

interface ToolbarTestContext {
  state: {
    previewImage: string | null;
    previewVisible: boolean;
    showDataPreviewDialog: boolean;
    previewDataContent: string;
    showImportDialog: boolean;
    importingTeamCode: boolean;
    decodingTeamCodeQr: boolean;
  };
  filesStore: {
    updateTab: ReturnType<typeof vi.fn>;
    exportData: ReturnType<typeof vi.fn>;
    workspaceDocument: ReturnType<typeof vi.fn>;
    prepareImport: ReturnType<typeof vi.fn>;
    addGraphTab: ReturnType<typeof vi.fn>;
    fileList: Array<{ id: string; name: string; graphRawData?: GraphDocument }>;
    activeFileId: string;
  };
  importSource: ReturnType<typeof ref<"json" | "teamCode">>;
  teamCodeInput: ReturnType<typeof ref<string>>;
  teamCodeValidationEnabled: ReturnType<typeof ref<boolean>>;
  teamCodeQrInputRef: ReturnType<typeof ref<HTMLInputElement | null>>;
  showMessage: ReturnType<typeof vi.fn>;
  refreshLogicFlowCanvas: ReturnType<typeof vi.fn>;
  commands: ReturnType<typeof useToolbarImportExportCommands>;
}

type ContextOptions = Partial<
  Pick<
    Parameters<typeof useToolbarImportExportCommands>[0],
    | "prepareTeamCodeImport"
    | "teamCodePreviewStyle"
    | "defaultAuthorName"
    | "watermark"
  >
>;

const createContext = (
  newTab = false,
  options?: ContextOptions,
): ToolbarTestContext => {
  const state = reactive({
    previewImage: null,
    previewVisible: false,
    showDataPreviewDialog: false,
    previewDataContent: "",
    showImportDialog: false,
    importingTeamCode: false,
    decodingTeamCodeQr: false,
  });

  const filesStore = {
    updateTab: vi.fn(),
    exportData: vi.fn(),
    workspaceDocument: vi.fn(),
    prepareImport: vi.fn(() => vi.fn()),
    addGraphTab: vi.fn(),
    fileList: [
      { id: "file-a", name: "alpha" },
      { id: "file-b", name: "beta" },
    ],
    activeFileId: "file-b",
  };

  const importSource = ref<"json" | "teamCode">("teamCode");
  const teamCodeInput = ref("");
  const teamCodeValidationEnabled = ref(false);
  const teamCodeQrInputRef = ref<HTMLInputElement | null>(null);
  const showMessage = vi.fn();
  const refreshLogicFlowCanvas = vi.fn();

  const commands = useToolbarImportExportCommands({
    openTeamInNewTab: ref(newTab),
    state,
    filesStore,
    logicFlowScope: Symbol("test-scope"),
    importSource,
    teamCodeInput,
    teamCodeValidationEnabled,
    teamCodeQrInputRef,
    watermark: {
      text: "wm",
      fontSize: 20,
      color: "rgba(0,0,0,0.1)",
      angle: -20,
      rows: 1,
      cols: 1,
    },
    showMessage,
    refreshLogicFlowCanvas,
    ...options,
  });

  return {
    state,
    filesStore,
    importSource,
    teamCodeInput,
    teamCodeValidationEnabled,
    teamCodeQrInputRef,
    showMessage,
    refreshLogicFlowCanvas,
    commands,
  };
};

const createDeferred = <T>() => {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const createPasteEvent = ({
  items = [],
  files = [],
  text = "",
}: {
  items?: (Pick<DataTransferItem, "kind" | "type"> &
    Partial<Pick<DataTransferItem, "getAsFile">>)[];
  files?: File[];
  text?: string;
} = {}): ClipboardEvent => {
  const event = new Event("paste", { cancelable: true });
  Object.defineProperty(event, "clipboardData", {
    value: {
      items,
      files,
      getData: (type: string) => (type === "text/plain" ? text : ""),
    },
  });
  return event as ClipboardEvent;
};

interface MockFileInput {
  type: string;
  accept: string;
  files: File[];
  value: string;
  onchange: ((event: Event) => void) | null;
  click: ReturnType<typeof vi.fn>;
}

const createMockFileInput = (files: File[]): MockFileInput => {
  const input = {
    type: "",
    accept: "",
    files,
    value: "filled",
    onchange: null,
    click: vi.fn(),
  } as MockFileInput;

  input.click = vi.fn(() => {
    input.onchange?.({ target: input } as unknown as Event);
  });

  return input;
};

const withStubbedInputElement = (input: MockFileInput) => {
  const originalCreateElement = document.createElement.bind(document);
  return vi.spyOn(document, "createElement").mockImplementation((tagName) => {
    if (tagName === "input") {
      return input as unknown as HTMLInputElement;
    }
    return originalCreateElement(tagName);
  });
};

const installMockFileReader = (readResult: string) => {
  class MockFileReader {
    public onload: ((event: ProgressEvent<FileReader>) => void) | null = null;

    public result: string | ArrayBuffer | null = null;

    readAsText() {
      this.result = readResult;
      this.onload?.({ target: this } as unknown as ProgressEvent<FileReader>);
    }
  }

  (
    globalThis as typeof globalThis & { FileReader: typeof FileReader }
  ).FileReader = MockFileReader as unknown as typeof FileReader;
};

describe("useToolbarImportExportCommands", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    (
      globalThis as typeof globalThis & { FileReader: typeof FileReader }
    ).FileReader = OriginalFileReader;
    (globalThis as typeof globalThis & { Image: typeof Image }).Image =
      OriginalImage;
    Object.defineProperty(globalThis.navigator, "clipboard", {
      configurable: true,
      value: OriginalClipboard,
    });
  });

  it.each([
    { name: "exports the committed title", replace: false },
    {
      name: "avoids exporting a replacement with the same active ID",
      replace: true,
    },
  ])("$name when finishing the focused editor", async ({ replace }) => {
    const context = createContext();
    const editor = document.createElement("div");
    editor.className = "onmyoji-flow-app";
    const input = document.createElement("input");
    editor.append(input);
    document.body.append(editor);
    onTestFinished(() => editor.remove());
    vi.mocked(getLogicFlowInstance).mockReturnValueOnce({
      container: editor,
    } as unknown as ReturnType<typeof getLogicFlowInstance>);
    input.addEventListener("blur", () => {
      queueMicrotask(() => {
        context.filesStore.fileList[1].name = input.value;
        if (replace)
          context.filesStore.fileList = [{ id: "file-b", name: "other draft" }];
      });
    });
    input.focus();
    input.value = "new title";
    const names: string[] = [];
    context.filesStore.exportData.mockImplementation(() => {
      const active = context.filesStore.fileList.find(
        (file) => file.id === context.filesStore.activeFileId,
      );
      names.push(active.name);
    });

    await context.commands.handleExport();

    expect(names).toEqual(replace ? [] : ["new title"]);
  });

  it("previews the same workspace document as the JSON download, including hidden codes", () => {
    const context = createContext();
    const data = {
      schemaVersion: "1.0.0",
      activeFile: "updated canvas",
      activeFileId: "file-b",
      fileList: [
        {
          id: "file-b",
          name: "updated canvas",
          qrImages: { "team:original": "data:image/png;base64,YQ==" },
        },
      ],
    };
    context.filesStore.workspaceDocument.mockReturnValue(data);
    context.commands.handlePreviewData();
    vi.runAllTimers();
    expect(context.state.showDataPreviewDialog).toBe(true);
    expect(JSON.parse(context.state.previewDataContent)).toEqual(data);
  });

  it("handlePreviewData keeps serialize-failure error behavior", () => {
    const context = createContext();
    context.filesStore.workspaceDocument.mockReturnValue({
      fileList: [{ payload: BigInt(1) }],
    });

    context.commands.handlePreviewData();

    vi.runAllTimers();

    expect(context.state.showDataPreviewDialog).toBe(false);
    expect(context.state.previewDataContent).toBe("");
    expect(context.showMessage).toHaveBeenCalledWith("error", "数据预览失败");
  });

  it("copyDataToClipboard keeps failure error behavior", async () => {
    const context = createContext();
    const writeText = vi.fn().mockRejectedValue(new Error("clipboard blocked"));

    Object.defineProperty(globalThis.navigator, "clipboard", {
      configurable: true,
      value: {
        writeText,
      },
    });
    context.state.previewDataContent = '{"schemaVersion":1}';

    await context.commands.copyDataToClipboard();

    expect(writeText).toHaveBeenCalledWith('{"schemaVersion":1}');
    expect(context.showMessage).toHaveBeenCalledWith("error", "复制失败");
  });

  it("openImportDialog resets source/input and opens import dialog", () => {
    const context = createContext();

    context.importSource.value = "teamCode";
    context.teamCodeInput.value = "some code";
    context.teamCodeValidationEnabled.value = true;
    context.state.showImportDialog = false;

    context.commands.openImportDialog();

    expect(context.importSource.value).toBe("json");
    expect(context.teamCodeInput.value).toBe("");
    expect(context.teamCodeValidationEnabled.value).toBe(false);
    expect(context.state.showImportDialog).toBe(true);
  });

  it("triggerJsonFileImport keeps parse-failure error behavior", () => {
    const context = createContext();
    const input = createMockFileInput([
      new File(["not-json"], "broken.json", { type: "application/json" }),
    ]);
    const createElementSpy = withStubbedInputElement(input);
    installMockFileReader("{invalid-json");
    context.importSource.value = "json";
    context.teamCodeInput.value = "#TA#DIRTY";
    context.state.showImportDialog = true;

    context.commands.triggerJsonFileImport();

    expect(context.state.showImportDialog).toBe(false);
    expect(context.importSource.value).toBe("json");
    expect(context.teamCodeInput.value).toBe("#TA#DIRTY");
    expect(context.filesStore.prepareImport).not.toHaveBeenCalled();
    expect(context.refreshLogicFlowCanvas).not.toHaveBeenCalled();
    expect(context.showMessage).toHaveBeenCalledWith("error", "文件格式错误");
    expect(input.value).toBe("");
    createElementSpy.mockRestore();
  });

  it("triggerJsonFileImport keeps no-file no-op behavior", () => {
    const context = createContext();
    const input = createMockFileInput([]);
    const createElementSpy = withStubbedInputElement(input);
    context.state.showImportDialog = true;

    context.commands.triggerJsonFileImport();

    expect(context.state.showImportDialog).toBe(false);
    expect(context.filesStore.prepareImport).not.toHaveBeenCalled();
    expect(context.refreshLogicFlowCanvas).not.toHaveBeenCalled();
    expect(context.showMessage).not.toHaveBeenCalled();
    expect(input.value).toBe("");
    createElementSpy.mockRestore();
  });

  it("handleTeamCodeImport keeps warning path when team code is empty", async () => {
    const context = createContext();

    context.teamCodeInput.value = "   ";

    await context.commands.handleTeamCodeImport();

    expect(context.showMessage).toHaveBeenCalledWith(
      "warning",
      "请先粘贴阵容码",
    );
    expect(context.filesStore.prepareImport).not.toHaveBeenCalled();
    expect(context.state.importingTeamCode).toBe(false);
  });

  const card = (name: string) => ({
    fileList: [
      {
        name,
        graphRawData: {
          nodes: [
            {
              id: "heading",
              type: "textNode",
              x: 100,
              y: 50,
              properties: {
                templateBinding: { kind: "text", field: "teamName" },
                style: { width: 200, height: 100 },
                text: { rich: false, content: name },
              },
            },
          ],
          edges: [],
        },
      },
    ],
  });
  const activeCanvas = () => {
    const live = {
      id: "author-note",
      type: "textNode",
      x: 100,
      y: 75,
      properties: {
        style: { width: 200, height: 150 },
        text: { content: "仅本卡借用", rich: false },
      },
    };
    const lf = {
      getGraphRawData: () => ({ nodes: [live], edges: [] }),
      getNodeModelById: () => ({ zIndex: 7 }),
      render: vi.fn(),
    };
    vi.mocked(getLogicFlowInstance).mockReturnValue(lf as never);
    return { live, lf };
  };
  it("appends below unsaved edits without replacing tabs or their contents", async () => {
    const { live, lf } = activeCanvas();
    const context = createContext();
    vi.mocked(convertTeamCodeToRootDocument).mockResolvedValue(card("8s"));
    context.teamCodeInput.value = " #TA#CODE ";
    context.state.showImportDialog = true;
    await context.commands.handleTeamCodeImport();
    expect(convertTeamCodeToRootDocument).toHaveBeenCalledWith("#TA#CODE");
    expect(context.filesStore.prepareImport).not.toHaveBeenCalled();
    expect(context.filesStore.updateTab).toHaveBeenCalledOnce();
    const nodes = lf.render.mock.calls[0][0].nodes;
    expect(nodes[0]).toEqual({ ...live, zIndex: 7 });
    expect(nodes[1].y - 50).toBeGreaterThan(150);
    expect(context.teamCodeInput.value).toBe("");
    expect(context.state.showImportDialog).toBe(false);
    expect(context.state.importingTeamCode).toBe(false);
    expect(context.showMessage).toHaveBeenCalledWith(
      "success",
      "阵容码导入成功",
    );
  });

  it("opens the incoming formation in a new tab without replacing existing designs", async () => {
    const context = createContext(true);
    const doc = card("第二套");
    vi.mocked(convertTeamCodeToRootDocument).mockResolvedValue(doc);
    context.teamCodeInput.value = "#TA#NEXT";
    await context.commands.handleTeamCodeImport();
    expect(context.filesStore.addGraphTab).toHaveBeenCalledWith(
      {
        ...doc.fileList[0].graphRawData,
        nodes: doc.fileList[0].graphRawData.nodes.map((node) => ({
          ...node,
          properties: {
            ...node.properties,
            meta: { teamCardId: expect.any(String) },
          },
        })),
      },
      "第二套",
    );
    expect(context.filesStore.prepareImport).not.toHaveBeenCalled();
  });

  it("passes validation through to the decoder", async () => {
    activeCanvas();
    const context = createContext();
    vi.mocked(convertTeamCodeToRootDocument).mockResolvedValue(card("测试"));
    context.teamCodeInput.value = "#TA#WITH_VALIDATION";
    context.teamCodeValidationEnabled.value = true;
    await context.commands.handleTeamCodeImport();
    expect(convertTeamCodeToRootDocument).toHaveBeenCalledWith(
      "#TA#WITH_VALIDATION",
      { formationValidation: true },
    );
    expect(context.filesStore.updateTab).toHaveBeenCalledOnce();
  });

  it("previews, restyles and confirms a single card from one decode", async () => {
    const style = ref("按码简写");
    const prepare = vi.fn(() => ({
      rootDocument: card(style.value),
      warnings: [],
      comparisonData: {
        teamName: "对照-" + style.value,
        teamCode: "",
        teamDescription: "",
        members: [],
      },
    }));
    const context = createContext(true, {
      prepareTeamCodeImport: prepare,
      teamCodePreviewStyle: () => style.value,
    });
    const source = { formation: { members: [] } };
    vi.mocked(fetchTeamCodeImportSource).mockResolvedValue(source);
    context.state.showImportDialog = true;
    context.teamCodeInput.value = " #TA#PREVIEW ";
    await context.commands.handleTeamCodePreview();
    expect(
      context.commands.teamCodePreview.value?.nodes[0].properties.text,
    ).toMatchObject({
      content: "按码简写",
    });
    expect(context.filesStore.addGraphTab).not.toHaveBeenCalled();
    expect(context.filesStore.updateTab).not.toHaveBeenCalled();

    style.value = "原始明细";
    await vi.advanceTimersByTimeAsync(0);
    expect(
      context.commands.teamCodePreview.value?.nodes[0].properties.text,
    ).toMatchObject({
      content: "原始明细",
    });
    expect(context.commands.comparisonData.value?.teamName).toBe(
      "对照-原始明细",
    );
    expect(prepare).toHaveBeenLastCalledWith(source, "#TA#PREVIEW");
    await context.commands.handleTeamCodeImport();
    expect(fetchTeamCodeImportSource).toHaveBeenCalledExactlyOnceWith(
      "#TA#PREVIEW",
    );
    expect(context.filesStore.addGraphTab).toHaveBeenCalledWith(
      expect.objectContaining({
        nodes: [
          expect.objectContaining({
            properties: expect.objectContaining({
              text: { content: "原始明细", rich: false },
            }),
          }),
        ],
      }),
      "原始明细",
    );
    expect(context.commands.teamCodePreview.value).toBeNull();
    expect(context.commands.comparisonData.value).toBeNull();
  });

  it("discards outdated previews and decoded data when the import dialog closes", async () => {
    const firstDecode = createDeferred<Record<string, unknown>>();
    const secondDecode = createDeferred<Record<string, unknown>>();
    vi.mocked(fetchTeamCodeImportSource)
      .mockReturnValueOnce(firstDecode.promise)
      .mockReturnValueOnce(secondDecode.promise);
    const prepare = vi.fn((source: Record<string, unknown>) => ({
      rootDocument: source,
      warnings: [],
    }));
    const context = createContext(true, { prepareTeamCodeImport: prepare });
    context.state.showImportDialog = true;
    context.teamCodeInput.value = "#TA#REOPEN";
    const firstPreview = context.commands.handleTeamCodePreview();
    context.state.showImportDialog = false;
    expect(context.teamCodeInput.value).toBe("");
    context.state.showImportDialog = true;
    context.teamCodeInput.value = "#TA#REOPEN";
    const secondPreview = context.commands.handleTeamCodePreview();

    firstDecode.resolve(card("旧预览"));
    await firstPreview;
    expect(prepare).not.toHaveBeenCalled();
    expect(context.commands.teamCodePreview.value).toBeNull();
    expect(context.commands.teamCodePreviewLoading.value).toBe(true);

    secondDecode.resolve(card("新预览"));
    await secondPreview;
    expect(fetchTeamCodeImportSource).toHaveBeenCalledTimes(2);
    expect(
      context.commands.teamCodePreview.value?.nodes[0].properties.text,
    ).toMatchObject({
      content: "新预览",
    });
    expect(context.filesStore.updateTab).not.toHaveBeenCalled();
  });

  it("keeps the newer style when an older preview finishes preparing last", async () => {
    const style = ref("最初");
    const older = createDeferred<{
      rootDocument: unknown;
      warnings: string[];
    }>();
    const prepare = vi.fn(() =>
      style.value === "最初"
        ? older.promise
        : Promise.resolve({ rootDocument: card(style.value), warnings: [] }),
    );
    const context = createContext(true, {
      prepareTeamCodeImport: prepare,
      teamCodePreviewStyle: () => style.value,
    });
    vi.mocked(fetchTeamCodeImportSource).mockResolvedValue({ formation: {} });
    context.state.showImportDialog = true;
    context.teamCodeInput.value = "#TA#STYLE";
    const olderPreview = context.commands.handleTeamCodePreview();
    await vi.advanceTimersByTimeAsync(0);
    expect(prepare).toHaveBeenCalledOnce();

    style.value = "更新";
    await vi.advanceTimersByTimeAsync(0);
    expect(
      context.commands.teamCodePreview.value?.nodes[0].properties.text,
    ).toMatchObject({ content: "更新" });
    older.resolve({ rootDocument: card("最初"), warnings: [] });
    await olderPreview;
    expect(
      context.commands.teamCodePreview.value?.nodes[0].properties.text,
    ).toMatchObject({ content: "更新" });
    expect(fetchTeamCodeImportSource).toHaveBeenCalledOnce();
  });

  it("lets a direct import retry a failed preview without leaving stale error or decode state", async () => {
    vi.mocked(fetchTeamCodeImportSource)
      .mockRejectedValueOnce(new Error("阵容码解析失败"))
      .mockResolvedValueOnce(card("已修复"));
    const context = createContext(true, {
      prepareTeamCodeImport: (source) => ({
        rootDocument: source,
        warnings: [],
      }),
    });
    context.state.showImportDialog = true;
    context.teamCodeInput.value = "#TA#RETRY";
    await context.commands.handleTeamCodePreview();
    expect(context.showMessage).toHaveBeenCalledWith("error", "阵容码解析失败");
    expect(context.commands.teamCodePreviewLoading.value).toBe(false);
    expect(context.commands.teamCodePreview.value).toBeNull();
    expect(context.filesStore.addGraphTab).not.toHaveBeenCalled();
    expect(context.state.showImportDialog).toBe(true);
    await context.commands.handleTeamCodeImport();
    expect(fetchTeamCodeImportSource).toHaveBeenCalledTimes(2);
    expect(context.filesStore.addGraphTab).toHaveBeenCalledOnce();
  });

  it("reports one error when confirmation takes over a pending preview", async () => {
    const decode = createDeferred<Record<string, unknown>>();
    vi.mocked(fetchTeamCodeImportSource).mockReturnValueOnce(decode.promise);
    const context = createContext(true, {
      prepareTeamCodeImport: (source) => ({
        rootDocument: source,
        warnings: [],
      }),
    });
    context.state.showImportDialog = true;
    context.teamCodeInput.value = "#TA#PENDING";
    const preview = context.commands.handleTeamCodePreview();
    const confirmation = context.commands.handleTeamCodeImport();
    decode.reject(new Error("阵容码解析失败"));
    await Promise.all([preview, confirmation]);
    expect(fetchTeamCodeImportSource).toHaveBeenCalledOnce();
    expect(context.showMessage).toHaveBeenCalledExactlyOnceWith(
      "error",
      "阵容码解析失败",
    );
    expect(context.commands.teamCodePreviewLoading.value).toBe(false);
    expect(context.filesStore.updateTab).not.toHaveBeenCalled();
  });

  it("prepares an ordered batch and applies title overrides without changing its source", async () => {
    const { lf } = activeCanvas();
    const context = createContext();
    const source = card("9s");
    const result = await context.commands.handleTeamBatchImport([
      { source, code: "9", title: "低配" },
      { source: card("5s"), code: "5" },
    ]);
    expect(result).toBe(true);
    expect(
      source.fileList[0].graphRawData.nodes[0].properties.text.content,
    ).toBe("9s");
    expect(lf.render).toHaveBeenCalledOnce();
    const nodes = lf.render.mock.calls[0][0].nodes;
    expect(nodes.map((n) => n.properties.text.content)).toEqual([
      "仅本卡借用",
      "低配",
      "5s",
    ]);
    expect(new Set(nodes.map((n) => n.id)).size).toBe(3);
    expect(nodes[2].y).toBeGreaterThan(nodes[1].y + 100);
  });

  it("keeps the preview and live graph intact if the last card fails validation", async () => {
    const { lf } = activeCanvas(),
      context = createContext();
    context.state.showImportDialog = true;
    expect(
      await context.commands.handleTeamBatchImport([
        { source: card("5s"), code: "5" },
        { source: { fileList: [] }, code: "8" },
      ]),
    ).toBe(false);
    expect(lf.render).not.toHaveBeenCalled();
    expect(context.filesStore.updateTab).not.toHaveBeenCalled();
    expect(context.state.showImportDialog).toBe(true);
    expect(context.state.importingTeamCode).toBe(false);
  });

  it("handleTeamCodeImport keeps conversion-failure error behavior", async () => {
    const context = createContext();

    vi.mocked(convertTeamCodeToRootDocument).mockRejectedValue(
      new Error("阵容码转换失败") as never,
    );
    context.teamCodeInput.value = "#TA#BROKEN";
    context.state.showImportDialog = true;

    await context.commands.handleTeamCodeImport();

    expect(convertTeamCodeToRootDocument).toHaveBeenCalledWith("#TA#BROKEN");
    expect(context.filesStore.prepareImport).not.toHaveBeenCalled();
    expect(context.refreshLogicFlowCanvas).not.toHaveBeenCalled();
    expect(context.state.importingTeamCode).toBe(false);
    expect(context.state.showImportDialog).toBe(true);
    expect(context.teamCodeInput.value).toBe("#TA#BROKEN");
    expect(context.showMessage).toHaveBeenCalledWith("error", "阵容码转换失败");
  });

  it("handleTeamCodeQrImport keeps decoding state recovery for async success/failure branches", async () => {
    const context = createContext();
    const successFile = new File(["qr-success"], "team-code-success.png", {
      type: "image/png",
    });
    const successTarget = {
      files: [successFile],
      value: "filled-success",
    } as unknown as HTMLInputElement;
    const successDeferred = createDeferred<string>();
    vi.mocked(decodeTeamCodeFromQrImage).mockReturnValueOnce(
      successDeferred.promise as never,
    );

    const successPromise = context.commands.handleTeamCodeQrImport({
      target: successTarget,
    } as unknown as Event);
    expect(context.state.decodingTeamCodeQr).toBe(true);

    successDeferred.resolve("#TA#SUCCESS");
    await successPromise;

    expect(context.state.decodingTeamCodeQr).toBe(false);
    expect(context.teamCodeInput.value).toBe("#TA#SUCCESS");
    expect(successTarget.value).toBe("");
    expect(context.showMessage).toHaveBeenCalledWith(
      "success",
      "二维码识别成功，已填入阵容码",
    );

    const failureFile = new File(["qr-failure"], "team-code-failure.png", {
      type: "image/png",
    });
    const failureTarget = {
      files: [failureFile],
      value: "filled-failure",
    } as unknown as HTMLInputElement;
    const failureDeferred = createDeferred<string>();
    vi.mocked(decodeTeamCodeFromQrImage).mockReturnValueOnce(
      failureDeferred.promise as never,
    );

    const failurePromise = context.commands.handleTeamCodeQrImport({
      target: failureTarget,
    } as unknown as Event);
    expect(context.state.decodingTeamCodeQr).toBe(true);

    failureDeferred.reject(new Error("二维码识别失败-异步"));
    await failurePromise;

    expect(context.state.decodingTeamCodeQr).toBe(false);
    expect(context.teamCodeInput.value).toBe("#TA#SUCCESS");
    expect(failureTarget.value).toBe("");
    expect(context.showMessage).toHaveBeenCalledWith(
      "error",
      "二维码识别失败-异步",
    );
  });

  it("handleTeamCodeQrImport keeps no-file no-op behavior", async () => {
    const context = createContext();
    const target = {
      files: [] as File[],
      value: "filled",
    } as unknown as HTMLInputElement;

    await context.commands.handleTeamCodeQrImport({
      target,
    } as unknown as Event);

    expect(decodeTeamCodeFromQrImage).not.toHaveBeenCalled();
    expect(context.teamCodeInput.value).toBe("");
    expect(context.state.decodingTeamCodeQr).toBe(false);
    expect(context.showMessage).not.toHaveBeenCalled();
    expect(target.value).toBe("");
  });

  it("reads clipboard data only on request and prefers a code over a secondary image", async () => {
    const read = vi.fn().mockResolvedValue([
      {
        types: ["image/png", "text/plain"],
        getType: async (type: string) =>
          type === "text/plain"
            ? { text: async () => "  #TA#TEXT  " }
            : new Blob(["image"], { type }),
      },
    ]);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { read },
    });
    const context = createContext();
    await context.commands.pasteTeamCodeFromClipboard();
    expect(read).not.toHaveBeenCalled();
    context.state.showImportDialog = true;
    await context.commands.pasteTeamCodeFromClipboard();
    expect(read).toHaveBeenCalledOnce();
    expect(context.teamCodeInput.value).toBe("#TA#TEXT");
    expect(decodeTeamCodeFromQrImage).not.toHaveBeenCalled();
    expect(fetchTeamCodeImportSource).not.toHaveBeenCalled();
  });

  it("recovers from denied clipboard access and reads the next image with accompanying text", async () => {
    const read = vi
      .fn()
      .mockRejectedValueOnce(new DOMException("denied", "NotAllowedError"))
      .mockResolvedValueOnce([
        {
          types: ["text/plain", "image/png"],
          getType: async (type: string) =>
            type === "text/plain"
              ? { text: async () => "screenshot" }
              : new Blob(["QR"], { type }),
        },
      ]);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { read },
    });
    const context = createContext();
    context.state.showImportDialog = true;
    context.teamCodeInput.value = "#TA#EXISTING";
    await context.commands.pasteTeamCodeFromClipboard();
    expect(context.teamCodeInput.value).toBe("#TA#EXISTING");
    expect(context.showMessage).toHaveBeenCalledWith(
      "error",
      expect.stringContaining("直接粘贴"),
    );
    expect(context.state.decodingTeamCodeQr).toBe(false);
    vi.mocked(decodeTeamCodeFromQrImage).mockResolvedValueOnce("#TA#NEW");
    await context.commands.pasteTeamCodeFromClipboard();
    expect(decodeTeamCodeFromQrImage).toHaveBeenCalledWith(
      expect.objectContaining({ type: "image/png" }),
    );
    expect(context.teamCodeInput.value).toBe("#TA#NEW");
    expect(context.commands.readingClipboard.value).toBe(false);
  });

  it.each(["items", "files"] as const)(
    "decodes a clipboard screenshot from %s and fills the team code",
    async (source) => {
      const context = createContext();
      context.state.showImportDialog = true;
      const image = new File(["qr"], "screenshot.png", { type: "image/png" });
      const event =
        source === "items"
          ? createPasteEvent({
              items: [
                { kind: "string", type: "text/html" },
                { kind: "file", type: image.type, getAsFile: () => image },
              ],
            })
          : createPasteEvent({ files: [image] });
      vi.mocked(decodeTeamCodeFromQrImage).mockResolvedValueOnce("#TA#PASTED");

      await context.commands.handleTeamCodePaste(event);

      expect(event.defaultPrevented).toBe(true);
      expect(decodeTeamCodeFromQrImage).toHaveBeenCalledExactlyOnceWith(image);
      expect(context.teamCodeInput.value).toBe("#TA#PASTED");
      expect(context.state.decodingTeamCodeQr).toBe(false);
      expect(context.showMessage).toHaveBeenCalledWith(
        "success",
        "二维码识别成功，已填入阵容码",
      );
    },
  );

  it.each([
    { name: "plain text", dialogOpen: true, mode: "teamCode", image: false },
    {
      name: "a closed dialog",
      dialogOpen: false,
      mode: "teamCode",
      image: true,
    },
    { name: "the JSON dialog", dialogOpen: true, mode: "json", image: true },
  ] as const)(
    "leaves paste unhandled for $name",
    async ({ dialogOpen, mode, image }) => {
      const context = createContext();
      context.state.showImportDialog = dialogOpen;
      context.importSource.value = mode;
      const event = image
        ? createPasteEvent({
            files: [new File(["qr"], "screenshot.png", { type: "image/png" })],
          })
        : createPasteEvent({
            items: [{ kind: "string", type: "text/plain" }],
            text: "#TA#PLAIN_TEXT",
          });
      if (!image) document.createElement("textarea").dispatchEvent(event);

      await context.commands.handleTeamCodePaste(event);

      expect(event.defaultPrevented).toBe(false);
      expect(decodeTeamCodeFromQrImage).not.toHaveBeenCalled();
      expect(context.teamCodeInput.value).toBe("");
      expect(context.showMessage).not.toHaveBeenCalled();
    },
  );

  it("preserves the current team code when a pasted image cannot be decoded", async () => {
    const context = createContext();
    context.state.showImportDialog = true;
    context.teamCodeInput.value = "#TA#EXISTING";
    const event = createPasteEvent({
      files: [new File(["image"], "screenshot.png", { type: "image/png" })],
    });
    vi.mocked(decodeTeamCodeFromQrImage).mockRejectedValueOnce(
      new Error("图片中没有阵容二维码"),
    );

    await context.commands.handleTeamCodePaste(event);

    expect(event.defaultPrevented).toBe(true);
    expect(context.teamCodeInput.value).toBe("#TA#EXISTING");
    expect(context.state.decodingTeamCodeQr).toBe(false);
    expect(context.showMessage).toHaveBeenCalledWith(
      "error",
      "图片中没有阵容二维码",
    );
  });

  it.each([
    "editing the input",
    "closing and reopening the dialog",
    "switching away from and back to team codes",
  ] as const)("discards a pending QR result after %s", async (action) => {
    const context = createContext();
    context.state.showImportDialog = true;
    const event = createPasteEvent({
      files: [new File(["qr"], "screenshot.png", { type: "image/png" })],
    });
    const deferred = createDeferred<string>();
    vi.mocked(decodeTeamCodeFromQrImage).mockReturnValueOnce(deferred.promise);

    const decoding = context.commands.handleTeamCodePaste(event);
    expect(context.state.decodingTeamCodeQr).toBe(true);

    if (action === "closing and reopening the dialog") {
      context.state.showImportDialog = false;
      context.state.showImportDialog = true;
    } else if (action === "switching away from and back to team codes") {
      context.importSource.value = "json";
      context.importSource.value = "teamCode";
    }
    if (action === "editing the input") context.teamCodeInput.value = "#TA#NEW";

    deferred.resolve("#TA#OLD");
    await decoding;

    expect(context.teamCodeInput.value).toBe(
      action === "editing the input" ? "#TA#NEW" : "",
    );
    expect(context.state.decodingTeamCodeQr).toBe(false);
    expect(context.showMessage).not.toHaveBeenCalled();
  });

  it("prepareCapture keeps missing-instance error behavior", async () => {
    const context = createContext();

    vi.mocked(getLogicFlowInstance).mockReturnValue(null);

    await context.commands.prepareCapture();

    expect(context.showMessage).toHaveBeenCalledWith(
      "error",
      "未找到 LogicFlow 实例，无法截图",
    );
    expect(context.state.previewImage).toBeNull();
    expect(context.state.previewVisible).toBe(false);
  });

  it("prepareCapture keeps empty-snapshot guard behavior", async () => {
    const context = createContext();
    const logicFlowInstance = {
      getSnapshotBase64: vi.fn().mockResolvedValue({ data: "" }),
    };

    vi.mocked(getLogicFlowInstance).mockReturnValue(logicFlowInstance as never);

    await context.commands.prepareCapture();

    expect(logicFlowInstance.getSnapshotBase64).toHaveBeenCalledTimes(1);
    expect(context.showMessage).toHaveBeenCalledWith(
      "error",
      "未获取到截图数据",
    );
    expect(context.state.previewImage).toBeNull();
    expect(context.state.previewVisible).toBe(false);
  });

  it("prepareCapture keeps watermark-processing failure behavior", async () => {
    const context = createContext();
    const logicFlowInstance = {
      getSnapshotBase64: vi
        .fn()
        .mockResolvedValue("data:image/png;base64,mock"),
    };
    class MockImage {
      public onload: (() => void) | null = null;

      public onerror: (() => void) | null = null;

      set src(_value: string) {
        this.onerror?.();
      }
    }

    vi.mocked(getLogicFlowInstance).mockReturnValue(logicFlowInstance as never);
    (globalThis as typeof globalThis & { Image: typeof Image }).Image =
      MockImage as unknown as typeof Image;

    await context.commands.prepareCapture();

    expect(logicFlowInstance.getSnapshotBase64).toHaveBeenCalledTimes(1);
    expect(context.showMessage).toHaveBeenCalledWith(
      "error",
      "截图失败: 快照加载失败",
    );
    expect(context.state.previewImage).toBeNull();
    expect(context.state.previewVisible).toBe(false);
  });

  it("paints each canvas's own author in live and saved graph exports", async () => {
    const watermark = {
      source: "author" as const,
      text: "自定义水印",
      fontSize: 20,
      color: "rgba(0,0,0,0.1)",
      angle: -20,
      rows: 1,
      cols: 1,
    };
    let defaultName = "默认作者";
    const { commands, filesStore, state, showMessage } = createContext(false, {
      watermark,
      defaultAuthorName: () => defaultName,
    });
    const author = (content: string, rich?: boolean): GraphDocument => ({
      nodes: [
        {
          id: "dojo_long_page_authorName",
          type: "textNode",
          properties: { style: DefaultNodeStyle, text: { content, rich } },
        },
      ],
      edges: [],
    });
    filesStore.fileList = [
      { id: "file-a", name: "已保存", graphRawData: author("本图作者", false) },
      { id: "file-b", name: "当前", graphRawData: author("旧名字") },
      {
        id: "file-c",
        name: "占位",
        graphRawData: author("<p><strong>作者名字</strong>&nbsp;</p>"),
      },
    ];
    vi.mocked(getLogicFlowInstance).mockReturnValue(
      snapshotFlow(
        author("<p><strong>实时</strong>&nbsp;作者</p>", true).nodes,
      ) as never,
    );
    class MockImage {
      width = 100;
      height = 100;
      onload: (() => void) | null = null;
      set src(_value: string) {
        this.onload?.();
      }
    }
    globalThis.Image = MockImage as unknown as typeof Image;
    vi.stubGlobal("URL", {
      createObjectURL: () => "blob:preview",
      revokeObjectURL: vi.fn(),
    });
    const fillText = vi.fn();
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockImplementation(function (this: HTMLCanvasElement) {
        return {
          canvas: this,
          drawImage: vi.fn(),
          save: vi.fn(),
          translate: vi.fn(),
          rotate: vi.fn(),
          fillText,
          restore: vi.fn(),
        } as unknown as CanvasRenderingContext2D;
      });
    const encode = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((done) => done(new Blob(["png"])));
    onTestFinished(() => {
      vi.unstubAllGlobals();
      getContext.mockRestore();
      encode.mockRestore();
    });

    await commands.prepareCapture();
    await commands.snapshot.preview("file-a");
    await commands.snapshot.preview("file-c");
    expect(fillText.mock.calls).toEqual([
      ["实时 作者", 0, 0],
      ["本图作者", 0, 0],
      ["默认作者", 0, 0],
    ]);

    state.previewVisible = false;
    defaultName = "";
    await commands.prepareCapture();
    fillText.mockClear();
    await commands.snapshot.preview("file-c");
    expect(fillText).not.toHaveBeenCalled();
    expect(showMessage).not.toHaveBeenCalled();

    const embed = createContext(false, { watermark });
    await embed.commands.prepareCapture();
    expect(fillText).toHaveBeenCalledExactlyOnceWith("自定义水印", 0, 0);
  });

  it.each([
    {
      ids: ["linkedPaper_long_draft"],
      width: 1120,
      height: 10000,
      continuous: true,
      parts: false,
      filename: "beta.png",
    },
    {
      ids: ["linkedPaper_page"],
      width: 1080,
      height: 4500,
      continuous: false,
      parts: true,
      filename: "beta-01.png",
    },
    {
      ids: ["linkedPaper_long_draft", "linkedPaper_page"],
      width: 1080,
      height: 10000,
      continuous: false,
      parts: false,
      filename: "beta.png",
    },
    {
      ids: ["videoCover_draft"],
      width: 1920,
      height: 1080,
      continuous: false,
      parts: false,
      filename: "beta.png",
    },
  ])(
    "preserves download choices for $ids at DPR 2",
    async ({ ids, width, height, continuous, parts, filename }) => {
      const context = createContext();
      const paper = {
        type: "vectorNode",
        x: width / 2,
        y: height / 2,
        width,
        height,
      };
      const nodes = [
        { ...paper, id: "linkedPaper_hidden", visible: false },
        ...ids.map((id) => ({
          ...paper,
          id,
          ...(continuous ? { x: 540, width: 1080 } : {}),
        })),
      ];
      const getSnapshotBase64 = vi
        .fn()
        .mockResolvedValue("data:image/png;base64,source");
      const rootEl = document.createElement("div");
      rootEl.innerHTML = '<svg><g class="lf-base"></g></svg>';
      Object.assign(rootEl.querySelector(".lf-base")!, {
        getBBox: () => ({ x: 0, y: 0, width, height }),
      });
      vi.mocked(getLogicFlowInstance).mockReturnValue({
        getSnapshotBase64,
        graphModel: { nodes, rootEl },
      } as never);
      class MockImage {
        public width = width * 2 + 2;
        public height = height * 2 + 2;
        public onload: (() => void) | null = null;

        set src(_value: string) {
          this.onload?.();
        }
      }
      globalThis.Image = MockImage as unknown as typeof Image;
      vi.stubGlobal("devicePixelRatio", 2);
      const realContext = {
        canvas: { width: width * 2, height: height * 2 },
        drawImage: vi.fn(),
        save: vi.fn(),
        translate: vi.fn(),
        rotate: vi.fn(),
        fillText: vi.fn(),
        restore: vi.fn(),
      } as unknown as CanvasRenderingContext2D;
      const getContext = vi
        .spyOn(HTMLCanvasElement.prototype, "getContext")
        .mockReturnValue(realContext);
      vi.stubGlobal("URL", {
        createObjectURL: vi.fn(() => "blob:preview"),
        revokeObjectURL: vi.fn(),
      });
      const encode = vi
        .spyOn(HTMLCanvasElement.prototype, "toBlob")
        .mockImplementation(function (
          this: HTMLCanvasElement,
          done: BlobCallback,
        ) {
          expect(this.width).toBe(width * 2);
          expect(this.height).toBe(height * 2);
          done(new Blob(["png"]));
        });
      const download = vi
        .spyOn(HTMLAnchorElement.prototype, "click")
        .mockImplementation(function (this: HTMLAnchorElement) {
          expect(this.download).toBe(filename);
        });
      onTestFinished(() => {
        vi.unstubAllGlobals();
        getContext.mockRestore();
        encode.mockRestore();
        download.mockRestore();
      });

      await context.commands.prepareCapture();

      expect(getSnapshotBase64).toHaveBeenCalledWith(undefined, undefined, {
        fileType: "png",
        backgroundColor: "#ffffff",
        partial: false,
        padding: 0,
      });
      expect(context.commands.snapshot.continuous.value).toBe(continuous);
      expect(context.commands.snapshot.paged.value).toBe(parts);
      expect(context.commands.snapshot.count.value).toBe(1);
      expect(encode).toHaveBeenCalledOnce();
      expect(context.state.previewVisible).toBe(true);
      if (!parts) {
        await context.commands.downloadPages();
        expect(context.showMessage).not.toHaveBeenCalled();
        expect(download).not.toHaveBeenCalled();
      }
      context.commands.downloadImage();
      expect(download).toHaveBeenCalledOnce();
    },
  );

  it("downloadImage keeps no-op behavior when preview image is empty", () => {
    const context = createContext();
    const createElementSpy = vi.spyOn(document, "createElement");

    context.state.previewImage = null;
    context.state.previewVisible = true;
    context.commands.downloadImage();

    expect(createElementSpy).not.toHaveBeenCalled();
    expect(context.state.previewVisible).toBe(true);
    createElementSpy.mockRestore();
  });

  it("downloadImage keeps close-preview behavior after download", () => {
    const context = createContext();
    const link = {
      href: "",
      download: "",
      click: vi.fn(),
    };
    const originalCreateElement = document.createElement.bind(document);
    const createElementSpy = vi
      .spyOn(document, "createElement")
      .mockImplementation((tagName: string) => {
        if (tagName === "a") {
          return link as unknown as HTMLAnchorElement;
        }
        return originalCreateElement(tagName);
      });

    context.state.previewImage = "data:image/png;base64,mock";
    context.state.previewVisible = true;

    context.commands.downloadImage();

    expect(link.href).toBe("data:image/png;base64,mock");
    expect(link.download).toBe("画布.png");
    expect(link.click).toHaveBeenCalledTimes(1);
    expect(context.state.previewVisible).toBe(false);
    createElementSpy.mockRestore();
  });

  it("handleClose keeps preview cleanup behavior", () => {
    const context = createContext();
    const done = vi.fn();

    context.state.previewImage = "data:image/png;base64,mock";
    context.commands.handleClose(done);

    expect(context.state.previewImage).toBeNull();
    expect(done).toHaveBeenCalledTimes(1);
  });
});
