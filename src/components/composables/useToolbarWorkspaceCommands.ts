import { confirmFlowAction } from "@/utils/flowConfirm";
import { useSafeI18n } from "@/ts/useSafeI18n";
import { getLogicFlowInstance, type LogicFlowScope } from "@/ts/useLogicFlow";

type MessageType = "success" | "warning" | "info" | "error";

type ShowMessage = (type: MessageType, message: string) => void;

interface ToolbarWorkspaceFileLike {
  teamOutput?: import("@/types/guideDocument").TeamOutput;
  graphRawData?: unknown;
  transform?: {
    SCALE_X: number;
    SCALE_Y: number;
    TRANSLATE_X: number;
    TRANSLATE_Y: number;
  };
}

interface ToolbarWorkspaceStoreLike {
  importData: (data: unknown) => void;
  resetWorkspace: () => void;
  updateTab: (id?: string) => void;
  getTab: (id: string) => ToolbarWorkspaceFileLike | undefined;
  activeFileId: string;
}

interface UseToolbarWorkspaceCommandsOptions {
  filesStore: ToolbarWorkspaceStoreLike;
  logicFlowScope: LogicFlowScope;
  showMessage: ShowMessage;
  refreshLogicFlowCanvas: (message?: string) => void;
}

export function useToolbarWorkspaceCommands(
  options: UseToolbarWorkspaceCommandsOptions,
) {
  const { filesStore, logicFlowScope, showMessage, refreshLogicFlowCanvas } =
    options;
  const { t } = useSafeI18n();

  const loadExample = () => {
    confirmFlowAction({
      title: t("loadExample"),
      message: t("confirm.load"),
      action: t("loadExample"),
      cancel: t("common.cancel"),
      destructive: true,
    })
      .then(() => {
        const defaultState = {
          fileList: [
            {
              label: "示例文件",
              name: "example",
              visible: true,
              type: "FLOW",
              groups: [
                {
                  shortDescription: "示例组",
                  groupInfo: [{}, {}, {}, {}, {}],
                  details: "这是一个示例文件",
                },
              ],
              flowData: {
                nodes: [],
                edges: [],
                viewport: { x: 0, y: 0, zoom: 1 },
              },
            },
          ],
          activeFile: "example",
        };
        filesStore.importData(defaultState);
        refreshLogicFlowCanvas("LogicFlow 画布已重新渲染（示例数据）");
        showMessage("success", "数据已恢复");
      })
      .catch(() => {
        showMessage("info", "选择了不恢复旧数据");
      });
  };

  const handleResetWorkspace = () => {
    confirmFlowAction({
      title: t("resetWorkspace"),
      message: t("confirm.reset"),
      action: t("resetWorkspace"),
      cancel: t("common.cancel"),
      destructive: true,
    })
      .then(() => {
        filesStore.resetWorkspace();
      })
      .catch(() => {
        // 用户取消
      });
  };

  const handleClearCanvas = () => {
    const activeId = filesStore.activeFileId;
    const activeFile = filesStore.getTab(activeId);
    confirmFlowAction({
      title: t("clearCanvas"),
      message: t("confirm.clear"),
      action: t("clearCanvas"),
      cancel: t("common.cancel"),
      destructive: true,
    })
      .then(() => {
        // A replaced workspace can reuse the same file ID.
        if (
          filesStore.activeFileId !== activeId ||
          filesStore.getTab(activeId) !== activeFile
        ) {
          showMessage("info", "画布已切换，已取消清空操作");
          return;
        }
        const lfInstance = getLogicFlowInstance(logicFlowScope) as any;

        if (lfInstance) {
          lfInstance.clearData();
          lfInstance.render({ nodes: [], edges: [] });
          lfInstance.zoom(1, [0, 0]);
        }

        if (activeFile) {
          if (activeFile.teamOutput)
            activeFile.teamOutput = {
              ...activeFile.teamOutput,
              ...(activeFile.teamOutput.version === 3
                ? {
                    matchups: [],
                    configs: [],
                    onmyoji: [],
                    unresolved: [],
                    importInfo: undefined,
                  }
                : { entries: [], guide: undefined }),
              origin: undefined,
              prefaceHeight: undefined,
              longTextHeights: undefined,
              longBodyHeights: undefined,
              title: "",
              note: "",
            };
          activeFile.graphRawData = { nodes: [], edges: [] };
          activeFile.transform = {
            SCALE_X: 1,
            SCALE_Y: 1,
            TRANSLATE_X: 0,
            TRANSLATE_Y: 0,
          };
          filesStore.updateTab(activeId);
        }

        showMessage("success", "当前画布已清空");
      })
      .catch(() => {
        // 用户取消
      });
  };

  return {
    loadExample,
    handleResetWorkspace,
    handleClearCanvas,
  };
}
