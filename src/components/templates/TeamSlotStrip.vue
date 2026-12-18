<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Grid } from "@element-plus/icons-vue";
import type { TeamTemplateData } from "@/types/teamTemplate";
import { resolveAssetUrl } from "@/utils/assetUrl";

const props = defineProps<{
  data: TeamTemplateData;
  modelValue: number | null;
  hideTeam?: boolean;
  buildLabels?: Record<number, string>;
}>();
const emit = defineEmits<{ "update:modelValue": [slot: number | null] }>();
const strip = ref<HTMLElement>();
const slots = computed(() => [
  ...(props.hideTeam
    ? []
    : [{ slot: null, label: "整队", name: "整队", status: "", avatar: "" }]),
  ...props.data.members.slice(0, 7).map((member, slot) => {
    const label = slot === 0 ? "阴阳师" : `${slot}号位`;
    const name = member.occupied
      ? member.main?.name?.trim() || (slot === 0 ? label : "式神")
      : "空位";
    const status = !member.occupied
      ? ""
      : slot === 0
        ? label
        : member.yuhunDisabled
          ? "配装关闭"
          : member.fields?.metric?.trim() || "";
    return {
      slot,
      label,
      name,
      status: props.buildLabels?.[slot] || status,
      avatar: member.occupied ? imageUrl(member.main?.avatar) : "",
    };
  }),
]);

const imageUrl = (value?: string) =>
  value ? (resolveAssetUrl(value) as string) : "";
const activeSlot = computed(() =>
  slots.value.some(({ slot }) => slot === props.modelValue)
    ? props.modelValue
    : null,
);
const slotKey = (slot: number | null) => slot ?? "team";
const slotLabel = ({ label, name, status }: (typeof slots.value)[number]) =>
  [...new Set([label, name, status].filter(Boolean))].join("，");
const buttonFor = (slot: number | null) =>
  strip.value?.querySelector<HTMLButtonElement>(
    `[data-slot="${slotKey(slot)}"]`,
  );

function reveal(slot: number | null) {
  const viewport = strip.value;
  const button = buttonFor(slot);
  if (!viewport || !button) return;
  const view = viewport.getBoundingClientRect();
  const item = button.getBoundingClientRect();
  if (item.right > view.right) viewport.scrollLeft += item.right - view.right;
  else if (item.left < view.left) viewport.scrollLeft += item.left - view.left;
}

watch(
  [() => props.modelValue, slots],
  () => {
    if (props.modelValue !== activeSlot.value) emit("update:modelValue", null);
  },
  { immediate: true, flush: "post" },
);
watch([activeSlot, slots, strip], () => reveal(activeSlot.value), {
  flush: "post",
});

function select(slot: number | null) {
  emit("update:modelValue", slot);
  reveal(slot);
}

function navigate(event: KeyboardEvent, index: number) {
  const last = slots.value.length - 1;
  let next: number;
  switch (event.key) {
    case "ArrowLeft":
      next = Math.max(0, index - 1);
      break;
    case "ArrowRight":
      next = Math.min(last, index + 1);
      break;
    case "Home":
      next = 0;
      break;
    case "End":
      next = last;
      break;
    default:
      return;
  }
  event.preventDefault();
  event.stopPropagation();
  if (next === index) return;
  const slot = slots.value[next].slot;
  select(slot);
  buttonFor(slot)?.focus({ preventScroll: true });
}

function hideBrokenImage(event: Event) {
  (event.currentTarget as HTMLImageElement).hidden = true;
}
</script>

<template>
  <div ref="strip" class="team-slot-strip" role="toolbar" aria-label="阵容槽位">
    <button
      v-for="(item, index) in slots"
      :key="slotKey(item.slot)"
      class="team-slot"
      type="button"
      :data-slot="slotKey(item.slot)"
      :aria-label="slotLabel(item)"
      :aria-pressed="activeSlot === item.slot"
      :tabindex="activeSlot === item.slot ? 0 : -1"
      :title="slotLabel(item)"
      @click="select(item.slot)"
      @focus="reveal(item.slot)"
      @keydown="navigate($event, index)"
    >
      <span v-if="item.slot" class="team-slot-number" aria-hidden="true">{{
        item.slot
      }}</span>
      <span class="team-slot-avatar" aria-hidden="true">
        <Grid v-if="item.slot === null" />
        <template v-else>
          {{ [...item.name][0] }}
          <img
            v-if="item.avatar"
            :key="item.avatar"
            :src="item.avatar"
            alt=""
            @error="hideBrokenImage"
          />
        </template>
      </span>
      <strong class="team-slot-name">{{ item.name }}</strong>
      <small v-if="item.status" class="team-slot-status">{{
        item.status
      }}</small>
    </button>
  </div>
</template>

<style scoped>
.team-slot-strip {
  container-type: inline-size;
  display: flex;
  inline-size: 100%;
  min-inline-size: 0;
  box-sizing: border-box;
  overflow-x: auto;
  gap: 4px;
  padding: 2px 2px 5px;
  overscroll-behavior-inline: contain;
  scrollbar-width: thin;
}
.team-slot {
  position: relative;
  display: flex;
  flex: 1 0 66px;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-inline-size: 0;
  min-block-size: 72px;
  padding: 5px 3px 4px;
  box-sizing: border-box;
  border: 1px solid transparent;
  border-radius: var(--el-border-radius-base, 4px);
  background: var(--el-fill-color-light, #f5f7fa);
  color: var(--el-text-color-primary, #303133);
  font: inherit;
  line-height: 1.25;
  cursor: pointer;
}
.team-slot:hover {
  background: var(--el-fill-color, #f0f2f5);
}
.team-slot[aria-pressed="true"] {
  border-color: var(--el-color-primary, #409eff);
  background: var(--el-color-primary-light-9, #ecf5ff);
}
.team-slot:focus-visible {
  outline: 2px solid var(--el-color-primary, #409eff);
  outline-offset: -2px;
}
.team-slot-number {
  position: absolute;
  inset-block-start: 5px;
  inset-inline-start: 4px;
  color: var(--el-text-color-secondary, #73767a);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}
.team-slot-avatar {
  position: relative;
  display: grid;
  place-items: center;
  inline-size: 30px;
  block-size: 30px;
  overflow: hidden;
  border-radius: 50%;
  background: var(--el-fill-color-dark, #ebedf0);
  color: var(--el-text-color-regular, #606266);
  font-size: 13px;
}
.team-slot-avatar svg {
  inline-size: 16px;
  block-size: 16px;
}
.team-slot-avatar img {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  object-fit: cover;
}
.team-slot-name,
.team-slot-status {
  max-inline-size: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.team-slot-name {
  font-size: 12px;
}
.team-slot-status {
  color: var(--el-text-color-secondary, #73767a);
  font-size: 10px;
}
@container (max-width: 540px) {
  .team-slot[aria-pressed="true"]:not([data-slot="team"]) {
    flex-basis: 114px;
  }
  .team-slot[aria-pressed="true"] .team-slot-name {
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
</style>
