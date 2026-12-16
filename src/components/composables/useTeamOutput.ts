import { computed, ref, watch } from "vue";

export type TeamOutputLayout = "portrait" | "cover" | "dojo";

// Keep the chosen output separate from the user's saved portrait template.
// This draft lasts one dialog session, including mode switches and retries.
export function useTeamOutput(active: () => boolean) {
  const layout = ref<TeamOutputLayout>("portrait");
  const explicit = ref(false);
  const autoDojo = ref(false);
  const direct = ref(false);
  const coverTitle = ref("");
  const coverSubtitle = ref("");
  const coverTheme = ref("builtin-moon");
  const dojo = computed(() => active() && layout.value === "dojo");
  const cover = computed(() => active() && layout.value === "cover");

  function choose(value: TeamOutputLayout) {
    explicit.value = true;
    autoDojo.value = false;
    layout.value = value;
  }
  function suggestDojo() {
    if (!active() || explicit.value || layout.value !== "portrait") return;
    autoDojo.value = true;
    layout.value = "dojo";
  }
  watch(
    active,
    (open) => {
      if (open) return;
      layout.value = "portrait";
      explicit.value = false;
      autoDojo.value = false;
      direct.value = false;
      coverTitle.value = "";
      coverSubtitle.value = "";
    },
    { flush: "sync" },
  );

  return {
    layout,
    choose,
    suggestDojo,
    direct,
    autoDojo,
    dojo,
    cover,
    coverTitle,
    coverSubtitle,
    coverTheme,
  };
}
