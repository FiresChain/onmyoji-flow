import { computed, shallowReactive, shallowRef, ref, watch } from "vue";
import { resolveAssetUrl } from "@/utils/assetUrl";
import { type TeamBatchEntry } from "@/utils/teamCardLayout";
import {
  cleanTeamText,
  resolveTeamCodeFormation,
} from "@/utils/teamCodeProjection";
import {
  decodeTeamCodeFromQrImage,
  fetchTeamCodeImportSource,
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
  file: File;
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

  let nextId = 0;
  let revision = 0;
  const previews = new Map<string, Promise<BatchPreview>>();

  const reset = () => {
    revision += 1;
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

  const getPreview = (code: string, validation: boolean) => {
    const key = `${Number(validation)}:${code}`;
    const cached = previews.get(key);
    if (cached) return cached;

    const preview = fetchTeamCodeImportSource(
      code,
      validation ? { formationValidation: true } : undefined,
    ).then((source) => {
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
    void preview.catch(() => {
      if (previews.get(key) === preview) previews.delete(key);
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
        const code = row.code ?? (await decodeTeamCodeFromQrImage(row.file));
        if (!isCurrent(row)) continue;
        row.code = code;
        const preview = await getPreview(code, validation);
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

  const selectFiles = (event: Event) => {
    const target = event.target as HTMLInputElement | null;
    const files = Array.from(target?.files ?? []);
    if (
      !options.isActive() ||
      options.isImporting() ||
      options.isDecodingSingleQr() ||
      rows.value.length > 0
    ) {
      if (target) target.value = "";
      return true;
    }
    if (files.length < 2) return false;
    if (target) target.value = "";
    rows.value = files.map((file) =>
      shallowReactive<TeamBatchRow>({
        id: nextId++,
        filename: file.name,
        file,
        status: "pending",
      }),
    );
    void process(rows.value);
    return true;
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
      revision += 1;
      skipFailures.value = false;
      const queue = rows.value.filter(
        (row) => row.code || row.status === "pending",
      );
      for (const row of queue) {
        row.error = undefined;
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
    updateTitle,
    retry,
    remove,
    move,
    confirm,
    reset,
  };
}
