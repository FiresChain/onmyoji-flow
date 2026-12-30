<script setup lang="ts">
import { ref } from "vue";
import { confirmFlowAction } from "@/utils/flowConfirm";
import { useSafeI18n } from "@/ts/useSafeI18n";
import { useGlobalMessage } from "@/ts/useGlobalMessage";
import { useLogicFlowScope, getLogicFlowInstance } from "@/ts/useLogicFlow";
import type { GraphDocument } from "@/ts/schema";
import { importedCard, cardMoveRoots } from "@/utils/teamCardLayout";

const props = defineProps<{ cardId: string; checkpoint?: () => boolean }>();
const emit = defineEmits<{ change: [removed: boolean] }>();
const { t } = useSafeI18n();
const { showMessage } = useGlobalMessage();
const scope = useLogicFlowScope();
const open = ref(false);
const x = ref(0),
  y = ref(0);

async function apply(remove: boolean) {
  const lf = getLogicFlowInstance(scope);
  if (!lf) return;
  // Embedded hosts without workspace history keep the destructive confirmation.
  if (remove && !props.checkpoint) {
    open.value = false;
    try {
      await confirmFlowAction({
        title: t("card.delete"),
        message: t("card.deleteHint"),
        action: t("card.delete"),
        cancel: t("common.cancel"),
        destructive: true,
      });
    } catch {
      return;
    }
  }
  try {
    // Read the live graph again after confirmation, including any changes
    // made while the popover was open. Do not cross a tab or selection change.
    if (
      lf !== getLogicFlowInstance(scope) ||
      !lf
        .getSelectElements(true)
        .nodes.some((n) => n.properties?.meta?.teamCardId === props.cardId)
    )
      return;
    const card = importedCard(
      lf.getGraphRawData() as GraphDocument,
      props.cardId,
    );
    if (card.nodes.some((n) => n.properties.meta?.locked))
      throw new Error(t("card.locked"));
    if (remove) {
      // Snapshot both sides of this multi-node edit before debounced graph events.
      if (props.checkpoint && !props.checkpoint())
        throw new Error(t("card.failed"));
      lf.clearSelectElements();
      // Delete children first: removing a group also removes its children.
      for (const item of [...card.nodes].sort(
        (a, b) =>
          Number(a.type === "dynamic-group") -
          Number(b.type === "dynamic-group"),
      )) {
        if (lf.getNodeModelById(item.id)) lf.deleteNode(item.id);
      }
      props.checkpoint?.();
    } else {
      if (!Number.isFinite(x.value) || !Number.isFinite(y.value)) return;
      lf.graphModel.moveNodes(cardMoveRoots(card), x.value, y.value);
    }
    open.value = false;
    emit("change", remove);
  } catch (e) {
    showMessage("warning", e instanceof Error ? e.message : t("card.failed"));
  }
}
</script>

<template>
  <el-popover
    v-model:visible="open"
    placement="top-start"
    trigger="click"
    :width="255"
    popper-class="onmyoji-flow-popper"
    @before-enter="
      x = 0;
      y = 0;
    "
  >
    <template #reference
      ><el-button class="flow-action card-action-trigger" size="small">{{
        t("card.actions")
      }}</el-button></template
    >
    <div class="card-move">
      <label
        >{{ t("card.horizontal")
        }}<el-input-number
          v-model="x"
          size="small"
          :step="20"
          :precision="0"
          :aria-label="t('card.horizontal')"
      /></label>
      <label
        >{{ t("card.vertical")
        }}<el-input-number
          v-model="y"
          size="small"
          :step="20"
          :precision="0"
          :aria-label="t('card.vertical')"
      /></label>
      <div class="card-buttons">
        <el-button size="small" type="danger" text @click="apply(true)">{{
          t("card.delete")
        }}</el-button>
        <el-button
          size="small"
          type="primary"
          :disabled="(!x && !y) || !Number.isFinite(x) || !Number.isFinite(y)"
          @click="apply(false)"
          >{{ t("card.move") }}</el-button
        >
      </div>
    </div>
  </el-popover>
</template>

<style scoped>
.card-action-trigger {
  margin-left: 6px;
}
.card-move {
  display: grid;
  gap: 10px;
}
.card-move label,
.card-buttons {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
}
.card-buttons {
  border-top: 1px solid var(--el-border-color-lighter);
  padding-top: 9px;
}
</style>
