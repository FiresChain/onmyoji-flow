import { onMounted, onUnmounted, ref } from "vue";
import { themeWeekday, untilThemeMidnight } from "@/configs/themePack";

// A suspended tab may miss its midnight timeout. Refresh on return as well.
export function useThemeWeekday() {
  const day = ref(themeWeekday());
  let timer: number;
  function refresh() {
    window.clearTimeout(timer);
    const now = Date.now();
    day.value = themeWeekday(now);
    timer = window.setTimeout(refresh, untilThemeMidnight(now));
  }
  onMounted(() => {
    refresh();
    document.addEventListener("visibilitychange", refresh);
  });
  onUnmounted(() => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", refresh);
  });
  return day;
}
