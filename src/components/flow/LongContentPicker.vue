<script setup lang="ts">
import { computed, ref } from "vue";
import { Plus, Picture, User } from "@element-plus/icons-vue";
import type { ContentSettings } from "@/components/composables/useLongContent";
import type {
  ContentKind,
  LongContent,
  SavedContent,
} from "@/types/longContent";
import {
  equivalentContent,
  matchesCanvasContent,
} from "@/utils/longContentLibrary";
import { preparePastedImage } from "@/utils/pastedImageNode";
import { useSafeI18n } from "@/ts/useSafeI18n";
import { useGlobalMessage } from "@/ts/useGlobalMessage";

const props = defineProps<{ kind: ContentKind; edit: ContentSettings }>();
const { t } = useSafeI18n();
const { showMessage } = useGlobalMessage();
const { draft } = props.edit;
const input = ref<HTMLInputElement>();
const confirming = ref(false);
const items = computed(() =>
  draft.library.items.filter((i) => i.kind === props.kind),
);
const selected = computed(() => props.edit.chosen(props.kind));
const author = computed(() =>
  selected.value?.kind === "author" ? selected.value : undefined,
);
const current = computed(
  () => draft.local[props.kind] ?? draft.current?.[props.kind],
);
const saved = computed(() => selected.value && selected.value.id !== "canvas");
const canCollect = computed(() => {
  const live = current.value;
  return live && !items.value.some((i) => matchesCanvasContent(i, live));
});
const byDefault = computed({
  get: () =>
    !!selected.value &&
    selected.value.id === draft.library.defaults[props.kind],
  set: (value: boolean) => {
    if (value && selected.value)
      draft.library.defaults[props.kind] = selected.value.id;
    else delete draft.library.defaults[props.kind];
  },
});
function select(item?: SavedContent) {
  draft.selected[props.kind] = item?.id;
  if (!draft.current && props.kind === "cover" && !item)
    delete draft.library.defaults.cover;
  draft.apply[props.kind] =
    !!draft.current && (!!item || props.kind === "cover");
  confirming.value = false;
}
function add(value: LongContent, apply = true) {
  const existing = items.value.find((item) => equivalentContent(item, value));
  if (existing) {
    select(existing);
    return existing;
  }
  const item = { ...value, id: crypto.randomUUID() };
  draft.library.items.push(item);
  select(item);
  if (!apply) draft.apply[props.kind] = false;
  return selected.value!;
}
function updateFromCanvas() {
  if (!current.value || !selected.value) return;
  Object.assign(selected.value, current.value, { id: selected.value.id });
  draft.apply[props.kind] = false;
}
function remove() {
  if (!selected.value) return;
  if (byDefault.value) byDefault.value = false;
  draft.library.items = draft.library.items.filter(
    (i) => i.id !== selected.value!.id,
  );
  select(
    items.value.find(
      (item) => item.id === draft.library.defaults[props.kind],
    ) ?? items.value[0],
  );
  draft.apply[props.kind] = false;
}
function changeAuthor(field: "name" | "bio" | "avatar", value: string) {
  const first = !author.value && !items.value.length;
  const item =
    author.value ??
    add({
      kind: "author",
      name: "",
      bio: "",
      avatar: "",
      showName: false,
      showBio: false,
      showAvatar: false,
    });
  if (item.kind !== "author") return;
  if (draft.current?.author && matchesCanvasContent(item, draft.current.author))
    draft.apply.author = true;
  item[field] = value;
  const visible =
    field === "avatar"
      ? "showAvatar"
      : field === "name"
        ? "showName"
        : "showBio";
  item[visible] = !!value.trim();
  if (first && !draft.current) byDefault.value = true;
}
async function upload() {
  const file = input.value?.files?.[0];
  if (!file || draft.uploading) return;
  input.value!.value = "";
  draft.uploading = true;
  try {
    const { url } = await preparePastedImage(file);
    if (props.kind === "cover") add({ kind: "cover", url });
    else changeAuthor("avatar", url);
  } catch {
    showMessage("error", t("flow.image.readFailed"));
  } finally {
    draft.uploading = false;
  }
}
</script>

<template>
  <div class="collection" :inert="draft.uploading">
    <input ref="input" type="file" hidden accept="image/*" @change="upload" />
    <div class="choices" :class="{ covers: kind === 'cover' }">
      <button
        v-if="kind === 'cover'"
        type="button"
        :aria-pressed="!selected"
        @click="select()"
      >
        <Picture />{{ t("settings.followTheme") }}
      </button>
      <button
        v-if="draft.local[kind] && canCollect"
        type="button"
        :aria-pressed="selected?.id === 'canvas'"
        @click="select(draft.local[kind])"
      >
        <img v-if="current?.kind === 'cover'" :src="current.url" alt="" />
        <img
          v-else-if="current?.kind === 'author' && current.avatar"
          :src="current.avatar"
          alt=""
        />
        <User v-else />
        <span>{{
          t(
            draft.current?.regular
              ? "settings.currentCanvas"
              : "settings.currentLong",
          )
        }}</span>
      </button>
      <button
        v-for="(item, index) in items"
        :key="item.id"
        type="button"
        :aria-pressed="selected?.id === item.id"
        @click="select(item)"
      >
        <template v-if="item.kind === 'author'">
          <img v-if="item.avatar" :src="item.avatar" alt="" />
          <User v-else />
          <span>{{ item.name || t("settings.unnamed") }}</span>
        </template>
        <template v-else>
          <img :src="item.url" alt="" />
          <span>{{ t("settings.cover") }} {{ index + 1 }}</span>
        </template>
        <small v-if="draft.library.defaults[kind] === item.id">{{
          t("settings.defaultItem")
        }}</small>
      </button>
      <button
        v-if="kind === 'cover' || items.length || draft.local.author"
        type="button"
        class="add"
        @click="kind === 'cover' ? input?.click() : select()"
      >
        <Plus />{{
          t(kind === "cover" ? "settings.addCover" : "settings.addAuthor")
        }}
      </button>
    </div>
    <div v-if="kind === 'author'" class="profile">
      <button type="button" class="avatar" @click="input?.click()">
        <img v-if="author?.avatar" :src="author.avatar" alt="" /><User v-else />
        {{ t("settings.avatar") }}
      </button>
      <div class="profile-fields">
        <label
          >{{ t("settings.authorName") }}
          <el-input
            :model-value="author?.name ?? ''"
            :placeholder="t('settings.nameHint')"
            @update:model-value="changeAuthor('name', $event)"
          />
        </label>
        <label
          >{{ t("settings.bio") }}
          <el-input
            type="textarea"
            :rows="2"
            resize="none"
            :model-value="author?.bio ?? ''"
            @update:model-value="changeAuthor('bio', $event)"
          />
        </label>
      </div>
    </div>
    <div v-if="current && canCollect" class="actions">
      <el-button
        @click="add(current, selected?.id === 'canvas' && draft.apply[kind])"
        >{{
          t(
            kind === "author"
              ? "settings.collectAuthor"
              : "settings.collectCover",
          )
        }}</el-button
      >
      <el-button v-if="saved" text @click="updateFromCanvas">{{
        t("settings.updateItem")
      }}</el-button>
    </div>
    <div v-if="selected || (kind === 'cover' && draft.current)" class="options">
      <label v-if="draft.current"
        ><input type="checkbox" v-model="draft.apply[kind]" />{{
          t(
            draft.current.regular
              ? "settings.applyCanvas"
              : "settings.applyLong",
          )
        }}</label
      >
      <label v-if="saved"
        ><input type="checkbox" v-model="byDefault" />{{
          t("settings.useDefault")
        }}</label
      >
      <div v-if="saved" class="remove">
        <el-button v-if="confirming" text @click="confirming = false">{{
          t("common.cancel")
        }}</el-button>
        <el-button
          type="danger"
          text
          @click="confirming ? remove() : (confirming = true)"
          >{{
            t(confirming ? "settings.confirmRemove" : "settings.removeItem")
          }}</el-button
        >
      </div>
    </div>
  </div>
</template>
<style scoped>
.collection {
  display: grid;
  gap: 16px;
}
.choices {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(164px, 100%), 1fr));
  gap: 8px;
  max-height: 156px;
  overflow: auto;
}
.choices:empty {
  display: none;
}
.choices button,
.avatar {
  display: flex;
  align-items: center;
  gap: 8px;
  font: inherit;
  cursor: pointer;
  color: inherit;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: var(--flow-radius, 5px);
  padding: 8px;
  min-width: 0;
}
.choices button:hover,
.avatar:hover {
  border-color: var(--el-color-primary-light-5);
  color: var(--el-color-primary);
}
.choices button[aria-pressed="true"] {
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
}
.choices span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.choices small {
  margin-inline-start: auto;
  flex: none;
  font-size: 11px;
  color: var(--el-color-primary);
}
.choices svg,
.choices img {
  width: 28px;
  height: 28px;
  object-fit: cover;
  border-radius: 50%;
  flex: none;
}
.choices svg,
.avatar svg {
  color: var(--el-text-color-secondary);
  padding: 5px;
  box-sizing: border-box;
  background: var(--el-fill-color-light);
}
.choices .add {
  color: var(--el-color-primary);
  border-style: dashed;
  justify-content: center;
}
.add svg {
  color: inherit;
  background: none;
  width: 15px;
  height: 15px;
  padding: 0;
}
.covers {
  max-height: 275px;
}
.covers button {
  flex-wrap: wrap;
  justify-content: center;
  align-content: center;
  min-height: 96px;
}
.covers img {
  width: 100%;
  height: 65px;
  border-radius: 4px;
}
.profile {
  display: flex;
  align-items: center;
  gap: 18px;
}
.profile-fields {
  display: grid;
  gap: 10px;
  flex: 1;
  min-width: 0;
}
.profile-fields label {
  display: grid;
  gap: 5px;
}
.avatar {
  flex-direction: column;
  border-color: transparent;
  color: var(--el-color-primary);
}
.avatar img,
.avatar svg {
  width: 72px;
  height: 72px;
  object-fit: cover;
  border-radius: 50%;
}
.avatar svg {
  padding: 17px;
}
.actions,
.options,
.options label {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.options {
  border-top: 1px solid var(--el-border-color-lighter);
  padding-top: 12px;
  gap: 12px;
}
.options label {
  gap: 6px;
  cursor: pointer;
  min-height: 30px;
}
.options input {
  width: 15px;
  height: 15px;
  margin: 0;
  accent-color: var(--el-color-primary);
}
.remove {
  margin-inline-start: auto;
}
.collection :deep(.el-button + .el-button) {
  margin-left: 0;
}
@media (max-width: 540px) {
  .choices {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .profile {
    gap: 8px;
  }
  .avatar img,
  .avatar svg {
    width: 52px;
    height: 52px;
  }
}
</style>
