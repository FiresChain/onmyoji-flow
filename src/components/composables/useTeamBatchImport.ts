import { computed, shallowReactive, shallowRef, ref, watch } from "vue";
import {
  detectLinkedRole,
  hasLinkedPair,
  type LinkedRole,
} from "@/utils/linkedTeams";
import { resolveAssetUrl } from "@/utils/assetUrl";
import { type TeamBatchEntry } from "@/utils/teamCardLayout";
import {
  cleanTeamText,
  resolveTeamCodeFormation,
} from "@/utils/teamCodeProjection";
import {
  decodeTeamCodeFromQrImage,
  createTeamCodeBatchDecoder,
} from "@/utils/teamCodeService";

type BatchMember = { name: string; avatar: string };
type BatchPreview = {
  source: TeamBatchEntry["source"];
  members: BatchMember[];
  defaultTitle: string;
};

export type TeamBatchRow = {
  id: number;
  filename: string;
  status: "pending" | "ready" | "failed";
  preview?: BatchPreview;
  title?: string;
  code?: string;
  error?: string;
  retryAt?: number;
  file?: File;
  role?: LinkedRole;
};

interface Options {
  isActive: () => boolean;
  isImporting: () => boolean;
  isDecodingSingleQr: () => boolean;
  formationValidation: () => boolean;
  apply: (entries: TeamBatchEntry[]) => Promise<boolean>;
}

export function useTeamBatchImport(options: Options) {
  const rows = shallowRef<TeamBatchRow[]>([]);
  const skipFailures = ref(false);
  const readyCount = computed(
    () => rows.value.filter((row) => row.status === "ready").length,
  );
  const failedCount = computed(
    () => rows.value.filter((row) => row.status === "failed").length,
  );
  const pending = computed(() =>
    rows.value.some((row) => row.status === "pending"),
  );
  const canConfirm = computed(
    () =>
      options.isActive() &&
      !options.isImporting() &&
      !pending.value &&
      readyCount.value > 0 &&
      (failedCount.value === 0 || skipFailures.value),
  );

  const linkedPair = computed(() =>
    hasLinkedPair(
      rows.value.flatMap((row) =>
        row.status === "ready" && row.preview ? [row.preview.source] : [],
      ),
    ),
  );
  const roleOf = (row: TeamBatchRow) =>
    row.role ?? (row.preview && detectLinkedRole(row.preview.source));
  const configCount = computed(
    () => rows.value.filter((row) => roleOf(row) === "config").length,
  );
  const battleCount = computed(
    () => rows.value.filter((row) => roleOf(row) === "battle").length,
  );
  const roleMismatch = computed(() =>
    rows.value.some(
      (row) =>
        row.status === "ready" &&
        row.role &&
        row.preview &&
        row.role !== detectLinkedRole(row.preview.source),
    ),
  );
  const autoGroup = () => {
    if (options.isImporting()) return;
    for (const row of rows.value)
      if (row.status === "ready") row.role = undefined;
  };
  const setRole = (id: number, role: LinkedRole) => {
    const row = rows.value.find((item) => item.id === id);
    if (row && !options.isImporting()) row.role = role;
  };

  const decode = createTeamCodeBatchDecoder();
  let controller = new AbortController();
  let nextId = 0;
  let revision = 0;
  const previews = new Map<string, Promise<BatchPreview>>();

  // Stop pending throttled requests when the dialog closes or validation changes.
  const invalidate = () => {
    revision += 1;
    controller.abort();
    controller = new AbortController();
  };
  const reset = () => {
    invalidate();
    rows.value = [];
    skipFailures.value = false;
    previews.clear();
  };

  const getDefaultTitle = (row: TeamBatchRow) =>
    row.preview?.defaultTitle ?? "";

  const updateTitle = (id: number, value: string) => {
    const row = rows.value.find((item) => item.id === id);
    if (!row || row.status !== "ready" || options.isImporting()) return;
    row.title = value === getDefaultTitle(row) ? undefined : value;
  };

  const getPreview = (code: string, validation: boolean, row: TeamBatchRow) => {
    const key = `${Number(validation)}:${code}`;
    const cached = previews.get(key);
    if (cached) return cached;

    const signal = controller.signal;
    const preview = decode(code, {
      signal,
      formationValidation: validation,
      onRateLimit: (retryAt) => {
        if (!signal.aborted) row.retryAt = retryAt;
      },
    }).then((source) => {
      const data = source.formation
        ? resolveTeamCodeFormation(source)
        : undefined;
      const rawTitle =
        cleanTeamText(source.teamName) ||
        (Array.isArray(source.fileList) &&
          cleanTeamText(source.fileList[0]?.name)) ||
        "官方阵容码";
      const members = (data?.members ?? []).flatMap(({ main }) =>
        main
          ? [
              {
                name: main.name || main.assetId,
                avatar: String(resolveAssetUrl(main.avatar) ?? ""),
              },
            ]
          : [],
      );
      return { source, members, defaultTitle: rawTitle };
    });
    previews.set(key, preview);
    const discard = () => {
      if (previews.get(key) === preview) previews.delete(key);
    };
    signal.addEventListener("abort", discard, { once: true });
    const detach = () => signal.removeEventListener("abort", discard);
    void preview.then(detach, () => {
      detach();
      discard();
    });
    return preview;
  };

  const process = async (queue: TeamBatchRow[]) => {
    const currentRevision = revision;
    const validation = options.formationValidation();
    const isCurrent = (row: TeamBatchRow) =>
      revision === currentRevision &&
      options.isActive() &&
      rows.value.includes(row);

    for (const row of queue) {
      if (!isCurrent(row)) continue;
      try {
        const code = row.code ?? (await decodeTeamCodeFromQrImage(row.file!));
        if (!isCurrent(row)) continue;
        row.code = code;
        const preview = await getPreview(code, validation, row);
        if (!isCurrent(row)) continue;
        row.preview = preview;
        row.status = "ready";
      } catch (error) {
        if (!isCurrent(row)) continue;
        row.error = error instanceof Error ? error.message : undefined;
        row.status = "failed";
      }
    }
  };

  function append(inputs: (File | string)[], role?: LinkedRole) {
    const added = inputs.map((input) =>
      shallowReactive<TeamBatchRow>({
        id: nextId++,
        ...(typeof input === "string"
          ? { code: input, filename: "粘贴的阵容码" }
          : { file: input, filename: input.name }),
        role,
        status: "pending",
      }),
    );
    skipFailures.value = false;
    rows.value = [...rows.value, ...added];
    void process(added);
  }
  const busy = () =>
    !options.isActive() ||
    options.isImporting() ||
    options.isDecodingSingleQr();
  const selectFiles = (
    files: File[],
    role?: LinkedRole,
    allowSingle = false,
  ) => {
    if (busy() || !files.length) return true;
    if (!role && !allowSingle && files.length < 2 && !rows.value.length)
      return false;
    append(files, role);
    return true;
  };
  const addCode = (code: string, role?: LinkedRole) => {
    if (!busy() && code.trim()) append([code.trim()], role);
  };

  const retry = (id: number, replacement?: File) => {
    const row = rows.value.find((item) => item.id === id);
    if (!row || row.status !== "failed" || options.isImporting()) return;
    if (replacement) {
      row.file = replacement;
      row.filename = replacement.name;
      row.code = undefined;
      row.preview = undefined;
    }
    skipFailures.value = false;
    row.error = undefined;
    row.retryAt = undefined;
    row.status = "pending";
    void process([row]);
  };

  const remove = (id: number) => {
    if (options.isImporting()) return;
    rows.value = rows.value.filter((row) => row.id !== id);
    skipFailures.value = false;
    if (!rows.value.length) reset();
  };

  const move = (id: number, offset: -1 | 1) => {
    if (options.isImporting()) return;
    const from = rows.value.findIndex((row) => row.id === id);
    const to = from + offset;
    if (from < 0 || to < 0 || to >= rows.value.length) return;
    const next = [...rows.value];
    [next[from], next[to]] = [next[to], next[from]];
    rows.value = next;
  };

  const confirm = async () => {
    if (!canConfirm.value) return;
    const currentRevision = revision;
    const entries = rows.value.flatMap((row) => {
      if (row.status !== "ready" || !row.preview || !row.code) return [];
      const title = row.title?.trim();
      return [
        {
          source: row.preview.source,
          code: row.code,
          ...(title && title !== getDefaultTitle(row) ? { title } : {}),
        },
      ];
    });
    if ((await options.apply(entries)) && revision === currentRevision) reset();
  };

  watch(
    options.isActive,
    (active) => {
      if (!active) reset();
    },
    { flush: "sync" },
  );
  watch(
    options.formationValidation,
    () => {
      if (!rows.value.length || options.isImporting()) return;
      invalidate();
      skipFailures.value = false;
      const queue = rows.value.filter(
        (row) => row.code || row.status === "pending",
      );
      for (const row of queue) {
        row.error = undefined;
        row.retryAt = undefined;
        row.status = "pending";
      }
      void process(queue);
    },
    { flush: "sync" },
  );

  return {
    rows,
    skipFailures,
    readyCount,
    failedCount,
    pending,
    canConfirm,
    getDefaultTitle,
    selectFiles,
    addCode,
    configCount,
    battleCount,
    linkedPair,
    roleMismatch,
    autoGroup,
    setRole,
    updateTitle,
    retry,
    remove,
    move,
    confirm,
    reset,
  };
}
