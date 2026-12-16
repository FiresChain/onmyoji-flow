import { computed, reactive, ref, watch } from "vue";
import type { TeamBatchRow } from "./useTeamBatchImport";
import {
  detectLinkedRole,
  linkTeams,
  type LinkedEntry,
  type LinkedRole,
} from "@/utils/linkedTeams";
import { BATTLES_PER_PAGE, createLinkedPages } from "@/utils/linkedTeamLayout";
import type { GuideMode } from "@/types/teamTemplate";

// Only display overrides live here. Keep decoded objects and the original codes
// in the batch import cache and materialize ordinary canvas nodes on confirm.
export function useLinkedBatch(props: {
  rows: TeamBatchRow[];
  linked?: boolean;
  pending: boolean;
}) {
  const title = ref("");
  const note = ref("");
  const theme = ref("builtin-sakura");
  const mode = ref<GuideMode>("suggested");
  const shortNames = ref(false);
  const page = ref(0);
  const edits = reactive(
    new Map<
      number,
      Pick<LinkedEntry, "role" | "scene" | "operation" | "speed">
    >(),
  );
  const role = (row: TeamBatchRow): LinkedRole =>
    edits.get(row.id)?.role ??
    row.role ??
    detectLinkedRole(row.preview!.source);
  const change = (
    row: TeamBatchRow,
    patch: Pick<LinkedEntry, "role" | "scene" | "operation" | "speed">,
  ) => {
    edits.set(row.id, { ...edits.get(row.id), ...patch });
  };
  const ready = computed(() =>
    props.rows.filter((r) => r.status === "ready" && r.preview && r.code),
  );
  const entries = computed(() =>
    ready.value.map((row) => ({
      source: row.preview!.source,
      code: row.code!,
      filename: row.filename,
      role: row.role,
      title: row.title?.trim() || row.preview!.defaultTitle,
      ...edits.get(row.id),
    })),
  );
  const projection = computed(() => {
    if (!props.linked || props.pending || !ready.value.length) return;
    try {
      const result = linkTeams(entries.value, {
        mode: mode.value,
        names: shortNames.value ? "short" : "full",
      });
      return { result, error: "" };
    } catch (cause) {
      return {
        result: undefined,
        error: cause instanceof Error ? cause.message : "组合排版失败",
      };
    }
  });
  const result = computed(() => projection.value?.result);
  const pages = computed(() =>
    result.value
      ? createLinkedPages(result.value, {
          title: title.value,
          note: note.value,
          theme: theme.value,
        })
      : [],
  );
  const summary = computed(() => {
    const data = result.value;
    if (!data) return "";
    const members = data.configs.reduce((sum, g) => sum + g.members.length, 0);
    return [
      data.battles.length && data.battles.length + " 套出战",
      data.configs.length &&
        data.configs.length + " 组配置 · " + members + " 位式神",
      data.total && `配装匹配 ${data.matched}/${data.total}`,
    ]
      .filter(Boolean)
      .join("　");
  });
  watch(
    () => pages.value.length,
    (length) => {
      if (length) page.value = Math.min(page.value, length - 1);
    },
  );
  // Titles can repeat. Map by the row's actual position within its role.
  function showRow(row: TeamBatchRow) {
    const data = result.value;
    if (!data || !row.preview) return;
    const type = role(row);
    const index = ready.value
      .filter((item) => role(item) === type)
      .indexOf(row);
    if (index < 0) return;
    if (type === "battle") page.value = Math.floor(index / BATTLES_PER_PAGE);
    else if (data.configs[index]?.members.length) {
      page.value =
        Math.ceil(data.battles.length / BATTLES_PER_PAGE) +
        data.configs.slice(0, index).filter((g) => g.members.length).length;
    }
  }
  return {
    title,
    note,
    theme,
    mode,
    shortNames,
    edits,
    role,
    change,
    showRow,
    page,
    projection,
    entries,
    pages,
    result,
    summary,
  };
}
