import { portableJSON } from "@/utils/portableArt";
import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  shallowRef,
  watch,
} from "vue";
import { getLogicFlowInstance, type LogicFlowScope } from "@/ts/useLogicFlow";
import {
  normalizeNodeStyle,
  normalizePropertiesWithStyle,
} from "@/ts/nodeStyle";
import type { GraphDocument, GraphNode } from "@/ts/schema";
import type {
  TeamTemplate,
  TeamTemplateData,
  TemplateAsset,
  GuideMode,
  GuidePresentation,
  TemplateBinding,
  TemplateMemberLayout,
  TemplateRepeatRule,
} from "@/types/teamTemplate";
import {
  createBuiltinTeamTemplates,
  DEFAULT_TEAM_TEMPLATE_ID,
  isBuiltinTeamTemplate,
} from "@/configs/teamTemplates";
import {
  captureTeamTemplate,
  cloneTemplateValue,
  createMemberPrototype,
  createTemplateId,
  inferRepeatRules,
  inferTemplateBindings,
  instantiateTeamTemplate,
  ensureTemplateValidationGroups,
  validateTemplateGraph,
} from "@/utils/teamTemplate";
import { templateSourceGraph } from "@/utils/teamCardLayout";
import {
  guideCapabilities,
  resolvePresentation,
  validatePresentation,
} from "@/utils/guidePresentation";
import { adaptTeamCodeDocument } from "@/utils/teamTemplateImport";
import { createTeamCodeQrDataUrl } from "@/utils/teamCodeQr";
import {
  DEFAULT_ASSET_BASE_URL,
  getAssetDataSource,
  isAssetCatalogLoaded,
} from "@/configs/assetCatalog";
import { resolveTeamCodeFormation } from "@/utils/teamCodeProjection";
import {
  decodeTeamCodeFromQrImage,
  fetchTeamCodeImportSource,
  projectTeamCodeImportSource,
} from "@/utils/teamCodeService";
import {
  createOriginalBundle,
  createTeamTemplateBundle,
  mergeTeamTemplateImport,
  readTeamTemplateLibrary,
  writeTeamTemplateLibrary,
  type TeamTemplateLibrary,
} from "@/utils/teamTemplateStorage";

interface TemplateStore {
  activeFileId: string;
  getTab: (id?: string) => { name?: string; graphRawData?: object } | undefined;
  addGraphTab: (graph: object, name: string) => string;
}
interface Options {
  logicFlowScope: LogicFlowScope;
  filesStore: TemplateStore;
  showMessage: (type: "success" | "warning" | "error", message: string) => void;
  refreshLogicFlowCanvas: () => void;
  formationValidation: () => boolean;
  guideMode?: () => GuideMode;
  presentation?: () => GuidePresentation;
}

const trialOnmyoji = {
  id: "10",
  name: "晴明",
  avatar: "Onmyoji/hero_10_10.png",
};

const trialSkills = [
  {
    id: "10:1008",
    name: "言灵·星",
    avatar: "OnmyojiSkill/hero_10_skill_1008.png",
  },
  {
    id: "10:1005",
    name: "言灵·灭",
    avatar: "OnmyojiSkill/hero_10_skill_1005.png",
  },
];
const trialSuits = {
  元兴寺: "300089",
  土蜘蛛: "300050",
  遗念火: "300079",
  火灵: "300019",
  涂佛: "300076",
  蜃气楼: "300054",
  狂骨: "300048",
  荒骷髅: "300052",
};
const trialShikigami = [
  {
    id: "557",
    name: "伊邪那美",
    avatar: "Shikigami/ssr/557.png",
    suits: ["元兴寺", "土蜘蛛"],
    fields: {
      mainStats: "速命生",
      metric: "效果命中 ≥140",
      speed: "速度 218–240",
    },
  },
  {
    id: "554",
    name: "纺愿缘结神",
    avatar: "Shikigami/sp/554.png",
    suits: ["遗念火", "蜃气楼"],
    fields: {
      mainStats: "速生爆伤",
      metric: "暴击伤害 ≥240",
      speed: "速度 176–210",
      ranges: "暴击 95–200%",
    },
  },
  {
    id: "372",
    name: "因幡辉夜姬",
    avatar: "Shikigami/sp/372.png",
    suits: ["火灵", "蜃气楼"],
    fields: {
      mainStats: "速生爆伤",
      metric: "暴击伤害 ≥260",
      speed: "速度 168–175",
    },
  },
  {
    id: "379",
    name: "不见岳",
    avatar: "Shikigami/ssr/379.png",
    suits: ["涂佛", "蜃气楼"],
    fields: {
      mainStats: "防防防",
      metric: "防御 ≥2200",
      speed: "速度 128–167",
    },
  },
  {
    id: "389",
    name: "须佐之男",
    avatar: "Shikigami/ssr/389.png",
    suits: ["狂骨", "荒骷髅"],
    fields: {
      mainStats: "攻攻爆伤",
      metric: "伤害输出 ≥21800",
      bonus: "计算加成　暴击伤害 +120%",
      speed: "速度 111–127",
      ranges: "暴击 100–200%",
      highestStat: "攻击最高",
    },
  },
  { id: "341", name: "鬼王酒吞童子", avatar: "Shikigami/sp/341.png" },
] as const;

const createTrialData = (slotCount: 6 | 7): TeamTemplateData => {
  // Use known catalog IDs so the text and icons describe the same equipment.
  const libraries = ["onmyoji", "onmyojiSkill", "shikigami", "yuhun"] as const;
  type Library = (typeof libraries)[number];
  const catalog = isAssetCatalogLoaded()
    ? new Map(
        libraries.map((library) => [
          library,
          getAssetDataSource(library, "zh"),
        ]),
      )
    : undefined;
  const asset = (
    library: Library,
    sample: { id: string; name: string; avatar: string },
  ): TemplateAsset => {
    const entry = catalog?.get(library)?.find(({ id }) => id === sample.id);
    return entry
      ? { ...entry, assetId: entry.id }
      : {
          assetId: sample.id,
          library,
          name: sample.name,
          avatar: `${DEFAULT_ASSET_BASE_URL}/assets/${sample.avatar}`,
        };
  };
  const skills = trialSkills.map((sample) => asset("onmyojiSkill", sample));
  return {
    teamName: `试套阵容 · ${slotCount} 槽`,
    teamDescription:
      "加成：攻击 20%\n操作：晴明锁星，其余妖术\n备注：作者试套数据",
    teamCode: "",
    members: [
      {
        occupied: true,
        main: asset("onmyoji", trialOnmyoji),
        skill: skills,
        yuhun: [],
        fields: { skills: skills.map(({ name }) => `${name} 5 级`).join("\n") },
      },
      ...trialShikigami.slice(0, slotCount - 1).map((sample) => {
        const member = {
          occupied: true,
          main: asset("shikigami", sample),
          skill: [],
        };
        if (!("suits" in sample))
          return { ...member, yuhunDisabled: true, yuhun: [] };
        const yuhun = sample.suits.map((name) => {
          const id = trialSuits[name];
          return asset("yuhun", { id, name, avatar: `Yuhun/${id}.png` });
        });
        return {
          ...member,
          speedTargetEnabled: true,
          yuhun,
          fields: {
            ...sample.fields,
            sets: yuhun.map(({ name }) => name).join("\n"),
          },
        };
      }),
    ],
  };
};

// Imported JSON may list the same binding properties in a different order.
export function sameTemplateBinding(
  left?: TemplateBinding,
  right?: TemplateBinding,
) {
  if (!left || !right || left.kind !== right.kind) return false;
  switch (right.kind) {
    case "asset":
      return (
        left.kind === "asset" &&
        left.slot === right.slot &&
        left.role === right.role &&
        left.index === right.index
      );
    case "guide":
      return (
        left.kind === "guide" &&
        left.variant === right.variant &&
        left.field === right.field &&
        left.slot === right.slot &&
        left.decoration === right.decoration
      );
    case "display":
      return (
        left.kind === "display" &&
        left.slot === right.slot &&
        left.field === right.field
      );
    case "memberText":
      return (
        left.kind === "memberText" &&
        left.slot === right.slot &&
        left.field === right.field
      );
    case "member":
      return left.kind === "member" && left.slot === right.slot;
    case "text":
      return left.kind === "text" && left.field === right.field;
    case "assetName":
      return left.kind === "assetName" && left.ownerId === right.ownerId;
    default:
      return true;
  }
}

const trialCardPngPrefix = "data:image/png;base64,";

const findTrialCardQr = ({ nodes }: GraphDocument) => {
  // A single imported card can share its canvas with unscoped annotations.
  // Only QR bindings belonging to that card are usable in that case.
  const cardId = nodes.find((node) => node.properties.meta?.teamCardId)
    ?.properties.meta?.teamCardId;
  const codes = nodes.filter(
    (node) =>
      node.properties.templateBinding?.kind === "teamQr" &&
      (!cardId || node.properties.meta?.teamCardId === cardId),
  );
  if (codes.length !== 1 || codes[0].type !== "imageNode") return;
  const url = codes[0].properties.image?.url;
  if (typeof url !== "string" || !url.startsWith(trialCardPngPrefix)) return;
  const png = url.slice(trialCardPngPrefix.length);
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(png)) return png;
};

export function useTeamTemplates(options: Options) {
  const builtins = computed(() => createBuiltinTeamTemplates());
  const sevenSlotBuiltins = computed(() => createBuiltinTeamTemplates(7));
  const library = ref<TeamTemplateLibrary>({
    templates: [],
    defaultId: DEFAULT_TEAM_TEMPLATE_ID,
  });
  const selectedId = ref(DEFAULT_TEAM_TEMPLATE_ID);
  const managerVisible = ref(false);
  const captureVisible = ref(false);
  const startInTrial = ref(false);
  const fromLibrary = ref(false);
  const trialInitialNodeId = ref("");
  const trialSource = ref<6 | 7 | "code">(6);
  const trialCode = ref("");
  const trialQrFile = shallowRef<File>();
  const trialCardQr = shallowRef<string>();
  const canTrialCard = computed(
    () => captureVisible.value && !!trialCardQr.value,
  );
  const trialData = shallowRef<TeamTemplateData>();
  const trialPending = ref(false);
  const trialError = ref("");
  let trialRequest = 0;
  const trialSample = computed(() =>
    trialSource.value === "code"
      ? trialData.value
      : createTrialData(trialSource.value),
  );
  const invalidateTrial = () => {
    trialRequest++;
    trialData.value = undefined;
    trialError.value = "";
    trialPending.value = false;
  };
  const clearTrialInput = () => {
    invalidateTrial();
    trialCode.value = "";
    trialQrFile.value = undefined;
  };
  const resetTrialSession = () => {
    trialSource.value = 6;
    trialCardQr.value = undefined;
    clearTrialInput();
  };
  const setTrialCode = (code: string) => {
    invalidateTrial();
    trialQrFile.value = undefined;
    trialCode.value = code;
  };
  const setTrialQrFile = (file: File) => {
    invalidateTrial();
    trialCode.value = "";
    trialQrFile.value = file;
  };
  watch(trialSource, clearTrialInput, { flush: "sync" });
  watch(
    captureVisible,
    (visible) => {
      if (!visible) {
        resetTrialSession();
        if (fromLibrary.value) managerVisible.value = true;
        fromLibrary.value = false;
      }
    },
    { flush: "sync" },
  );
  if (getCurrentScope()) onScopeDispose(resetTrialSession);

  const submitTrial = async () => {
    if (
      !captureVisible.value ||
      trialSource.value !== "code" ||
      trialPending.value ||
      trialData.value
    )
      return;

    const request = ++trialRequest;
    const isCurrent = () => request === trialRequest && captureVisible.value;
    trialPending.value = true;
    trialError.value = "";
    try {
      const code = trialQrFile.value
        ? (await decodeTeamCodeFromQrImage(trialQrFile.value)).trim()
        : trialCode.value.trim();
      if (!isCurrent()) return;
      if (!code.startsWith("#TA#") || code.length === 4)
        throw new Error("请提供以 #TA# 开头的阵容码");

      const formationValidation = options.formationValidation();
      const source = await fetchTeamCodeImportSource(
        code,
        formationValidation ? { formationValidation: true } : undefined,
      );
      if (!isCurrent()) return;
      const data = source.formation
        ? resolveTeamCodeFormation(source)
        : adaptTeamCodeDocument(source, "").data;
      // Generate once so binding a QR field later reuses this trial result.
      const teamQr = await createTeamCodeQrDataUrl(code).catch(() => undefined);
      if (isCurrent()) trialData.value = { ...data, teamCode: "", teamQr };
    } catch (error) {
      if (isCurrent())
        trialError.value =
          error instanceof Error ? error.message : "阵容码解析失败";
    } finally {
      if (isCurrent()) trialPending.value = false;
    }
  };
  const trialFromCard = async () => {
    const png = trialCardQr.value;
    if (!canTrialCard.value || !png) return;
    trialSource.value = "code";
    try {
      const bytes = Uint8Array.from(atob(png), (byte) => byte.charCodeAt(0));
      setTrialQrFile(
        new File([bytes], "本卡二维码.png", { type: "image/png" }),
      );
    } catch {
      clearTrialInput();
      trialError.value = "无法读取本卡二维码，可换图或输入阵容码";
      return;
    }
    await submitTrial();
  };
  const managerId = ref(DEFAULT_TEAM_TEMPLATE_ID);
  const draftName = ref("");
  const draftPresentation = ref<GuidePresentation>({});
  const draftGraph = ref<GraphDocument>({ nodes: [], edges: [] });
  const selectedDraftNodeId = ref("");
  const selectedDraftNode = computed<GraphNode | undefined>(() =>
    draftGraph.value.nodes.find(
      (node) => node.id === selectedDraftNodeId.value,
    ),
  );
  const draftMemberLayout = ref<TemplateMemberLayout>({ mode: "expanded" });
  const draftRules = ref<TemplateRepeatRule[]>([]);
  const overwriteId = ref("");
  const saveAsCopy = ref(false);
  const editSources = new Map<string, string>();
  const designTabs = ref(new Set<string>());
  const isDesignTab = () =>
    designTabs.value.has(options.filesStore.activeFileId);
  const defaultId = computed(() => library.value.defaultId);
  const useManaged = () => {
    if (!managedTemplate.value) return;
    selectedId.value = managerId.value;
    managerVisible.value = false;
  };
  const templates = computed(() => [
    ...builtins.value,
    ...library.value.templates,
  ]);
  const selectedTemplate = computed(() =>
    templates.value.find((item) => item.id === selectedId.value),
  );
  const managedTemplate = computed(() =>
    templates.value.find((item) => item.id === managerId.value),
  );
  const managedPreview = computed(() => {
    const template = managedTemplate.value;
    if (!template || !managerVisible.value) return undefined;
    if (!template.presentation) return template.graph;
    try {
      const seven = template.graph.nodes.some((n) => {
        const b = n.properties.templateBinding;
        return b?.kind === "asset" && b.role === "main" && b.slot === 6;
      });
      return instantiateTeamTemplate(template, createTrialData(seven ? 7 : 6))
        .graph;
    } catch {
      // An incomplete custom template can still be opened for editing.
      return template.graph;
    }
  });
  const report = (error: unknown) =>
    options.showMessage(
      "error",
      error instanceof Error ? error.message : "模板操作失败",
    );
  const reload = () => {
    try {
      library.value = readTeamTemplateLibrary();
    } catch (error) {
      report(error);
    }
  };
  reload();
  selectedId.value = library.value.defaultId;
  const commit = (next: TeamTemplateLibrary) => {
    writeTeamTemplateLibrary(next);
    library.value = next;
  };
  const attempt = (fn: () => void) => {
    try {
      fn();
    } catch (error) {
      report(error);
    }
  };
  const openManager = () => {
    reload();
    managerId.value =
      selectedId.value || library.value.defaultId || DEFAULT_TEAM_TEMPLATE_ID;
    managerVisible.value = true;
  };
  const setDefault = (id: string) =>
    attempt(() => {
      const latest = readTeamTemplateLibrary();
      commit({ ...latest, defaultId: id });
      selectedId.value = id;
      options.showMessage("success", "已设为默认导入模板");
    });
  const chooseForImport = (id: string) => {
    selectedId.value = id;
  };
  const saveToLibrary = (template: TeamTemplate) => {
    const latest = readTeamTemplateLibrary();
    const index = latest.templates.findIndex((item) => item.id === template.id);
    if (index < 0) latest.templates.push(template);
    else latest.templates[index] = template;
    commit(latest);
  };
  // Save the source design and display settings, never a decoded preview graph.
  const saveImportStyle = (name: string) => {
    const source = selectedTemplate.value;
    if (!source || !name.trim()) return false;
    try {
      const template = captureTeamTemplate(
        name.trim(),
        source.graph,
        source.repeatRules,
        createTemplateId(),
        source.memberLayout,
        resolvePresentation(source.graph, {
          ...source.presentation,
          ...options.presentation?.(),
        }),
      );
      saveToLibrary(template);
      selectedId.value = template.id;
      options.showMessage("success", "已存为新模板，默认模板不变");
      return true;
    } catch (error) {
      report(error);
      return false;
    }
  };
  const cloneManaged = () =>
    attempt(() => {
      const template = cloneTemplateValue(managedTemplate.value!);
      template.id = createTemplateId();
      template.name += "（副本）";
      saveToLibrary(template);
      managerId.value = template.id;
    });
  const renameManaged = (name: string) =>
    attempt(() => {
      if (
        !managedTemplate.value ||
        isBuiltinTeamTemplate(managedTemplate.value.id)
      )
        return;
      saveToLibrary(
        captureTeamTemplate(
          name,
          managedTemplate.value.graph,
          managedTemplate.value.repeatRules,
          managedTemplate.value.id,
          managedTemplate.value.memberLayout,
          managedTemplate.value.presentation,
        ),
      );
    });
  const deleteManaged = () =>
    attempt(() => {
      const id = managerId.value;
      if (isBuiltinTeamTemplate(id)) return;
      const latest = readTeamTemplateLibrary();
      commit({
        templates: latest.templates.filter((item) => item.id !== id),
        defaultId:
          latest.defaultId === id ? DEFAULT_TEAM_TEMPLATE_ID : latest.defaultId,
      });
      if (selectedId.value === id) selectedId.value = DEFAULT_TEAM_TEMPLATE_ID;
      managerId.value = DEFAULT_TEAM_TEMPLATE_ID;
    });
  const editManaged = () =>
    attempt(() => {
      const template = managedTemplate.value;
      if (!template) return;
      const fileId = options.filesStore.addGraphTab(
        // The design lives in a separate tab. Keep layout anchors (e.g.
        // Matrix's footer) until instantiation, which remaps every node ID.
        cloneTemplateValue(template.graph),
        `${template.name} · 模板编辑`,
      );
      editSources.set(fileId, template.id);
      designTabs.value.add(fileId);
      managerVisible.value = false;
      options.refreshLogicFlowCanvas();
    });
  const openManagedTrial = () =>
    attempt(() => {
      const template = managedTemplate.value;
      if (!template) return;
      resetTrialSession();
      // The library opens an isolated editable copy, even on a blank canvas.
      // Preserve explicit resource rules instead of inferring from positions.
      draftGraph.value = cloneTemplateValue(template.graph);
      draftRules.value = cloneTemplateValue(template.repeatRules);
      draftPresentation.value = cloneTemplateValue(template.presentation ?? {});
      draftMemberLayout.value = cloneTemplateValue(
        template.memberLayout ?? { mode: "expanded" },
      );
      draftName.value = template.name + " · 副本";
      overwriteId.value = "";
      saveAsCopy.value = true;
      trialInitialNodeId.value = "";
      selectedDraftNodeId.value =
        draftGraph.value.nodes.find((n) => {
          const b = n.properties.templateBinding;
          return b?.kind === "asset" && b.slot === 0 && b.role === "main";
        })?.id ?? "";
      const canvas = getLogicFlowInstance(options.logicFlowScope);
      if (canvas) {
        const active = canvas.getGraphRawData() as GraphDocument;
        const selection = (
          canvas.getSelectElements?.(true)?.nodes ?? []
        ).flatMap((n) => (n.id ? [n.id] : []));
        try {
          trialCardQr.value = findTrialCardQr(
            templateSourceGraph(active, selection),
          );
        } catch {
          // A custom template can still be tried when no single card is selected.
          trialCardQr.value = undefined;
        }
      }
      startInTrial.value = true;
      fromLibrary.value = true;
      managerVisible.value = false;
      captureVisible.value = true;
    });
  const openCapture = () =>
    attempt(() => {
      fromLibrary.value = false;
      resetTrialSession();
      const lf = getLogicFlowInstance(options.logicFlowScope);
      if (!lf) throw new Error("画布尚未就绪");
      const workspace = cloneTemplateValue(
        lf.getGraphRawData(),
      ) as GraphDocument;
      const raw = templateSourceGraph(
        workspace,
        (lf.getSelectElements?.(true)?.nodes ?? [])
          .map((n) => n.id)
          .filter((id): id is string => !!id),
      );
      if (!raw.nodes.length) throw new Error("请先在画布中完成一套阵容设计");
      const cardQr = findTrialCardQr(raw);
      raw.nodes.forEach((node) => {
        node.properties = normalizePropertiesWithStyle(node.properties);
        node.zIndex = lf.getNodeModelById(node.id)?.zIndex ?? node.zIndex;
      });
      draftGraph.value = inferTemplateBindings(raw);
      draftRules.value = inferRepeatRules(draftGraph.value);
      // The authoring tree starts at “阴阳师图标”, so its first canvas
      // selection must point at that same data field. Selecting the first
      // graph node made a background or other fixed decoration appear to be
      // the onmyoji icon, which in turn exposed the wrong scope editor.
      selectedDraftNodeId.value =
        draftGraph.value.nodes.find((node) => {
          const binding = node.properties.templateBinding;
          return (
            binding?.kind === "asset" &&
            binding.slot === 0 &&
            binding.role === "main" &&
            binding.index === 0
          );
        })?.id ||
        draftGraph.value.nodes.find(
          (node) =>
            node.type === "assetSelector" && !node.properties.templateBinding,
        )?.id ||
        draftGraph.value.nodes[0]?.id ||
        "";
      const sourceId =
        raw === workspace
          ? editSources.get(options.filesStore.activeFileId) || ""
          : "";
      const source = templates.value.find((item) => item.id === sourceId);
      const cardDefaults = raw.nodes.find(
        (n) => n.properties.meta?.guidePresentation,
      )?.properties.meta?.guidePresentation;
      draftPresentation.value = source?.presentation
        ? cloneTemplateValue(source.presentation)
        : cardDefaults && guideCapabilities(raw).rules
          ? validatePresentation(cardDefaults)
          : {};
      const stamped = draftGraph.value.nodes.find((node) => {
        const b = node.properties.templateBinding;
        const repeat = node.properties.meta?.templateRepeat;
        return (
          b?.kind === "member" &&
          b.slot === 1 &&
          repeat &&
          ["horizontal", "vertical"].includes(repeat.direction) &&
          Number.isFinite(repeat.gap) &&
          repeat.gap >= 0
        );
      });
      const sourceLayout =
        source?.memberLayout ??
        (stamped && {
          mode: "repeat" as const,
          prototypeGroupId: stamped.id,
          ...stamped.properties.meta!.templateRepeat!,
        });
      if (sourceLayout?.mode === "repeat") {
        const prototype = draftGraph.value.nodes.find((node) => {
          const binding = node.properties.templateBinding;
          return (
            node.type === "dynamic-group" &&
            binding?.kind === "member" &&
            binding.slot === 1
          );
        });
        if (
          prototype ||
          draftGraph.value.nodes.some(
            (n) => n.id === sourceLayout.prototypeGroupId,
          )
        ) {
          draftMemberLayout.value = {
            ...sourceLayout,
            prototypeGroupId: prototype?.id || sourceLayout.prototypeGroupId,
          };
        } else {
          draftMemberLayout.value = { mode: "expanded" };
          setMemberLayoutMode("repeat");
          updateMemberRepeatLayout({
            direction: sourceLayout.direction,
            gap: sourceLayout.gap,
          });
        }
      } else draftMemberLayout.value = { mode: "expanded" };
      overwriteId.value = isBuiltinTeamTemplate(sourceId) ? "" : sourceId;
      saveAsCopy.value = !overwriteId.value;
      draftName.value =
        source?.name || options.filesStore.getTab()?.name || "我的阵容模板";
      trialCardQr.value = cardQr;
      trialInitialNodeId.value = "";
      startInTrial.value = false;
      captureVisible.value = true;
    });
  const openTrial = (nodeId?: string) => {
    openCapture();
    if (!captureVisible.value) return;
    startInTrial.value = true;
    const target =
      typeof nodeId === "string"
        ? draftGraph.value.nodes.find((n) => n.id === nodeId)
        : undefined;
    if (target) {
      trialInitialNodeId.value = target.id;
      selectedDraftNodeId.value = target.id;
      const b = target.properties.templateBinding;
      if (b && "slot" in b && b.slot === 6) trialSource.value = 7;
    }
  };
  const updateBinding = (nodeId: string, b: TemplateBinding | undefined) => {
    const node = draftGraph.value.nodes.find((item) => item.id === nodeId);
    if (!node) return;
    const nextBinding: TemplateBinding = b || { kind: "hidden" };
    if (
      nextBinding.kind === "asset" &&
      draftGraph.value.nodes.some(
        (other) =>
          other.id !== nodeId &&
          sameTemplateBinding(other.properties.templateBinding, nextBinding),
      )
    ) {
      report(new Error("这个资源槽位已有绑定，请先选择其他槽位或解除原绑定"));
      return;
    }
    const previousOwnerId = node.properties.meta?.assetNameOwnerId;
    if (
      previousOwnerId &&
      (nextBinding.kind === "display" ||
        nextBinding.kind === "memberText" ||
        nextBinding.kind === "guide" ||
        nextBinding.kind === "text")
    ) {
      report(new Error("名称标签跟随头像，请选择独立文本绑定"));
      return;
    }
    if (
      previousOwnerId &&
      (b?.kind !== "assetName" || b.ownerId !== previousOwnerId)
    ) {
      const previousOwner = draftGraph.value.nodes.find(
        (item) => item.id === previousOwnerId,
      );
      if (previousOwner?.properties.assetName?.labelNodeId === nodeId)
        previousOwner.properties.assetName = {
          ...previousOwner.properties.assetName,
          visible: false,
          labelNodeId: null,
        };
      delete node.properties.meta.assetNameOwnerId;
    }
    if (
      node.properties.templateBinding?.kind === "teamQr" &&
      nextBinding.kind !== "teamQr"
    ) {
      node.properties.image = { url: "", fit: "contain" };
    }
    node.properties.templateBinding = nextBinding;
    if (
      nextBinding.kind === "fixed" &&
      node.properties.meta?.visible === false
    ) {
      node.properties.meta.visible = true;
    }
    if (nextBinding.kind === "asset") {
      node.properties.templateScope = {
        kind: "resource",
        slot: nextBinding.slot,
        role: nextBinding.role,
        index: nextBinding.index,
      };
    } else if (
      nextBinding.kind === "member" ||
      nextBinding.kind === "memberText" ||
      (nextBinding.kind === "display" && nextBinding.slot !== undefined)
    ) {
      node.properties.templateScope = {
        kind: "member",
        slot: nextBinding.slot,
      };
    } else if (
      nextBinding.kind === "team" ||
      nextBinding.kind === "text" ||
      nextBinding.kind === "display" ||
      (nextBinding.kind === "guide" && nextBinding.slot == null) ||
      nextBinding.kind === "teamQr"
    ) {
      node.properties.templateScope = { kind: "team" };
    } else if (nextBinding.kind === "assetName") {
      const ownerBinding = draftGraph.value.nodes.find(
        (item) => item.id === nextBinding.ownerId,
      )?.properties.templateBinding;
      if (ownerBinding?.kind === "asset")
        node.properties.templateScope = {
          kind: "resource",
          slot: ownerBinding.slot,
          role: ownerBinding.role,
          index: ownerBinding.index,
        };
    } else {
      delete node.properties.templateScope;
    }
    if (nextBinding.kind === "asset" && node.type === "assetSelector") {
      for (const label of draftGraph.value.nodes) {
        const labelBinding = label.properties.templateBinding;
        if (
          label.properties.meta?.assetNameOwnerId === node.id &&
          (!labelBinding ||
            labelBinding.kind === "hidden" ||
            labelBinding.kind === "assetName")
        )
          label.properties.templateBinding = {
            kind: "assetName",
            ownerId: node.id,
          };
      }
    }
    if (nextBinding.kind === "fixed" && node.type === "assetSelector") {
      for (const label of draftGraph.value.nodes) {
        if (
          label.properties.meta?.assetNameOwnerId === node.id &&
          (!label.properties.templateBinding ||
            ["assetName", "hidden"].includes(
              label.properties.templateBinding.kind,
            ))
        ) {
          label.properties.templateBinding = { kind: "fixed" };
          delete label.properties.templateScope;
        }
      }
    }
    if (nextBinding.kind === "hidden" && node.type === "assetSelector") {
      for (const label of draftGraph.value.nodes) {
        if (
          label.properties.meta?.assetNameOwnerId === node.id &&
          label.properties.templateBinding?.kind === "assetName"
        )
          label.properties.templateBinding = { kind: "hidden" };
      }
    }
    if (nextBinding.kind === "assetName") {
      node.properties.meta = {
        ...node.properties.meta,
        assetNameOwnerId: nextBinding.ownerId,
      };
      const owner = draftGraph.value.nodes.find(
        (item) => item.id === nextBinding.ownerId,
      );
      if (owner)
        owner.properties.assetName = {
          ...owner.properties.assetName,
          visible: true,
          labelNodeId: nodeId,
        };
    }
    const previousRules = draftRules.value;
    draftRules.value = inferRepeatRules(draftGraph.value).map((rule) => {
      const previous = previousRules.find(
        (item) =>
          item.slot === rule.slot &&
          item.role === rule.role &&
          item.prototypeNodeId === rule.prototypeNodeId,
      );
      return previous || rule;
    });
  };
  const selectDraftNode = (nodeId: string) => {
    if (draftGraph.value.nodes.some((node) => node.id === nodeId))
      selectedDraftNodeId.value = nodeId;
  };
  const applySelectedBinding = (binding: TemplateBinding) => {
    if (!selectedDraftNodeId.value) return;
    updateBinding(selectedDraftNodeId.value, binding);
  };
  const bindTemplateField = (binding: TemplateBinding, nodeId: string) => {
    const current = draftGraph.value.nodes.find((node) =>
      sameTemplateBinding(node.properties.templateBinding, binding),
    );
    if (current && current.id !== nodeId && binding.kind === "asset")
      updateBinding(current.id, undefined);
    updateBinding(nodeId, binding);
    selectDraftNode(nodeId);
  };
  const unbindTemplateField = (binding: TemplateBinding) => {
    for (const node of draftGraph.value.nodes.filter((item) =>
      sameTemplateBinding(item.properties.templateBinding, binding),
    ))
      updateBinding(node.id, undefined);
    selectedDraftNodeId.value = "";
  };
  const setMemberLayoutMode = (mode: TemplateMemberLayout["mode"]) => {
    if (mode === "expanded") {
      draftMemberLayout.value = { mode };
      return;
    }
    let group = draftGraph.value.nodes.find((node) => {
      const binding = node.properties.templateBinding;
      return (
        node.type === "dynamic-group" &&
        binding?.kind === "member" &&
        binding.slot > 0
      );
    });
    if (!group) {
      try {
        group = createMemberPrototype(draftGraph.value);
      } catch (error) {
        draftMemberLayout.value = { mode: "expanded" };
        report(error);
        return;
      }
    }
    draftMemberLayout.value = {
      mode,
      prototypeGroupId: group.id,
      direction: "horizontal",
      gap: 12,
    };
    selectDraftNode(group.id);
  };
  const updateMemberRepeatLayout = (
    patch: Partial<Extract<TemplateMemberLayout, { mode: "repeat" }>>,
  ) => {
    if (draftMemberLayout.value.mode !== "repeat") return;
    draftMemberLayout.value = { ...draftMemberLayout.value, ...patch };
    if (patch.prototypeGroupId) selectDraftNode(patch.prototypeGroupId);
  };
  const updateDraftNodeAppearance = (
    nodeId: string,
    patch: {
      x: number;
      y: number;
      width: number;
      height: number;
      fill: string;
      stroke: string;
      strokeWidth: number;
      radius: number;
      opacity: number;
      textColor: string;
      fontSize: number;
      textContent?: string;
      imageUrl?: string;
    },
  ) => {
    const node = draftGraph.value.nodes.find((item) => item.id === nodeId);
    if (!node) return;
    node.x = patch.x;
    node.y = patch.y;
    const style = normalizeNodeStyle({
      ...node.properties.style,
      width: patch.width,
      height: patch.height,
      fill: patch.fill,
      stroke: patch.stroke,
      strokeWidth: patch.strokeWidth,
      radius: patch.radius,
      opacity: patch.opacity,
      textStyle: {
        ...node.properties.style.textStyle,
        color: patch.textColor,
        fontSize: patch.fontSize,
      },
    });
    node.properties.style = style;
    Object.assign(node.properties, {
      width: style.width,
      height: style.height,
    });
    node.width = style.width;
    node.height = style.height;
    if (
      patch.textContent != null &&
      node.type === "textNode" &&
      node.properties.templateBinding?.kind === "fixed" &&
      node.properties.text?.content !== patch.textContent
    )
      node.properties.text = { content: patch.textContent, rich: false };
    if (patch.imageUrl != null && node.type === "imageNode")
      node.properties.image = { ...node.properties.image, url: patch.imageUrl };
  };
  const captureDraftTemplate = (id: string) => {
    // Keep preview and save on the same detached draft snapshot.
    const graph = cloneTemplateValue(draftGraph.value);
    for (const node of graph.nodes) {
      const ownerId = node.properties.meta?.assetNameOwnerId;
      if (!ownerId) continue;
      const owner = graph.nodes.find((item) => item.id === ownerId);
      if (owner)
        owner.properties.assetName = {
          ...owner.properties.assetName,
          labelNodeId: node.id,
          offsetX: node.x! - owner.x!,
          offsetY: node.y! - owner.y! - owner.properties.style.height / 2,
        };
    }
    return captureTeamTemplate(
      draftName.value,
      graph,
      draftRules.value,
      id,
      draftMemberLayout.value,
      {
        ...resolvePresentation(graph, draftPresentation.value),
        ...draftPresentation.value,
      },
    );
  };
  const previewCapture = (localSlots?: 6 | 7) => {
    const data = localSlots ? createTrialData(localSlots) : trialSample.value;
    const origins = new Map<string, string>();
    if (!data) return { graph: null, warnings: [], error: "", origins };
    const isReal = !localSlots && trialSource.value === "code";
    try {
      const template = captureDraftTemplate("local-preview");
      const result = instantiateTeamTemplate(
        template,
        data,
        undefined,
        undefined,
        origins,
      );
      const warnings = [...result.warnings];
      if (
        data.members[6]?.occupied &&
        result.graph.nodes.some((n) => {
          const b = n.properties.templateBinding;
          return b?.kind === "asset" && b.role === "main" && b.slot > 0;
        }) &&
        !result.graph.nodes.some((node) => {
          const binding = node.properties.templateBinding;
          return (
            binding?.kind === "asset" &&
            binding.slot === 6 &&
            binding.role === "main" &&
            node.properties.meta?.visible !== false
          );
        })
      )
        warnings.push("第 6 个式神尚未绑定，七槽预览会留空");
      if (
        !data.teamQr &&
        !(
          template.presentation?.mode !== "original" &&
          template.presentation?.rules?.hidden?.includes("qr")
        ) &&
        template.graph.nodes.some(
          (node) => node.properties.templateBinding?.kind === "teamQr",
        )
      )
        warnings.push(
          isReal ? "此阵容码无法生成二维码" : "本地示例不生成阵容二维码",
        );
      return {
        graph: result.graph,
        warnings,
        error: "",
        origins,
        trialDataInOrder: data,
      };
    } catch (cause) {
      return {
        graph: null,
        warnings: [] as string[],
        origins,
        error: cause instanceof Error ? cause.message : "试套阵容失败",
      };
    }
  };
  const saveCapture = () =>
    attempt(() => {
      const template = captureDraftTemplate(
        !saveAsCopy.value && overwriteId.value
          ? overwriteId.value
          : createTemplateId(),
      );
      saveToLibrary(template);
      if (!fromLibrary.value) {
        editSources.set(options.filesStore.activeFileId, template.id);
        if (
          guideCapabilities(template.graph).free &&
          !draftGraph.value.nodes.some(
            (node) => node.properties.meta?.teamCardId,
          )
        )
          designTabs.value.add(options.filesStore.activeFileId);
      }
      captureVisible.value = false;
      managerId.value = template.id;
      managerVisible.value = true;
      options.showMessage("success", "阵容模板已保存");
    });
  const download = async (all: boolean | "originals") => {
    try {
      const payload =
        all === "originals"
          ? createOriginalBundle()
          : all
            ? createTeamTemplateBundle(templates.value)
            : managedTemplate.value;
      if (!payload) return;
      const url = URL.createObjectURL(
        new Blob([await portableJSON(payload)], {
          type: "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download =
        all === "originals"
          ? "flow-originals.templates.json"
          : all
            ? "onmyoji-flow-templates.json"
            : "onmyoji-flow-template.json";
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      report(error);
    }
  };
  const importFile = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    try {
      const file = input.files?.[0];
      if (!file) return;
      if (file.size > 10 * 1024 * 1024)
        throw new Error("模板文件超过 10 MB，请拆分导入");
      const next = mergeTeamTemplateImport(
        readTeamTemplateLibrary(),
        JSON.parse(await file.text()),
      );
      commit(next);
      managerId.value = next.templates[next.templates.length - 1].id;
      options.showMessage("success", "模板已导入");
    } catch (error) {
      report(error);
    } finally {
      input.value = "";
    }
  };
  const prepareTeamCodeImport = (
    source: Record<string, unknown>,
    code: string,
  ) => {
    const formationValidation = options.formationValidation();
    if (!selectedId.value) {
      return {
        rootDocument: projectTeamCodeImportSource(source, {
          formationValidation,
        }),
        warnings: [],
      };
    }
    const adapted = adaptTeamCodeDocument(source, code);
    const template =
      adapted.data.members.length === 7 &&
      isBuiltinTeamTemplate(selectedId.value)
        ? sevenSlotBuiltins.value.find((item) => item.id === selectedId.value)
        : selectedTemplate.value;
    if (!template) throw new Error("所选模板不存在，请重新选择模板");
    const mode = options.guideMode?.();
    const presentation = options.presentation?.();
    const overrides = presentation && { ...presentation };
    const applyTemplate = (teamQr?: string) => {
      const result = instantiateTeamTemplate(
        template,
        {
          ...adapted.data,
          teamQr,
        },
        mode,
        overrides,
      );
      if (formationValidation) ensureTemplateValidationGroups(result.graph);
      for (const node of result.graph.nodes) {
        const b = node.properties.templateBinding;
        if (node.properties.groupMeta)
          node.properties.groupMeta.ruleEnabled =
            formationValidation && !(b?.kind === "member" && b.slot === 0);
      }
      validateTemplateGraph(result.graph);
      adapted.root.fileList[0].graphRawData = result.graph;
      return {
        rootDocument: adapted.root,
        warnings: result.warnings,
        // The temporary comparison needs source fields only, never the code.
        ...(guideCapabilities(template.graph).rules
          ? {
              comparisonData: {
                ...adapted.data,
                teamCode: "",
                teamQr: undefined,
              },
            }
          : {}),
      };
    };
    const preferences = resolvePresentation(template.graph, {
      ...template.presentation,
      ...overrides,
    });
    if (
      ((mode ?? preferences.mode) !== "original" &&
        preferences.rules?.hidden?.includes("qr")) ||
      !template.graph.nodes.some(
        (n) => n.properties.templateBinding?.kind === "teamQr",
      )
    )
      return applyTemplate();
    return createTeamCodeQrDataUrl(code).then(applyTemplate);
  };
  return {
    templates,
    userTemplates: computed(() => library.value.templates),
    selectedId,
    defaultId,
    useManaged,
    isDesignTab,
    selectedTemplate,
    managerVisible,
    managerId,
    managedTemplate,
    managedPreview,
    captureVisible,
    startInTrial,
    trialInitialNodeId,
    openTrial,
    openManagedTrial,
    fromLibrary,
    trialSource,
    trialCode,
    trialQrFile,
    trialSample,
    trialPending,
    trialError,
    canTrialCard,
    setTrialCode,
    setTrialQrFile,
    submitTrial,
    trialFromCard,
    draftName,
    draftPresentation,
    draftGraph,
    selectedDraftNodeId,
    selectedDraftNode,
    draftMemberLayout,
    draftRules,
    overwriteId,
    saveAsCopy,
    openManager,
    openCapture,
    setDefault,
    chooseForImport,
    saveImportStyle,
    cloneManaged,
    renameManaged,
    deleteManaged,
    editManaged,
    updateBinding,
    selectDraftNode,
    applySelectedBinding,
    bindTemplateField,
    unbindTemplateField,
    setMemberLayoutMode,
    updateMemberRepeatLayout,
    updateDraftNodeAppearance,
    previewCapture,
    saveCapture,
    download,
    importFile,
    prepareTeamCodeImport,
  };
}
