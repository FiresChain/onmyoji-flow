export const BUILD_GROUP_SIZE = 5;

export function textBuildGroup(index: number) {
  const number = Math.floor(index / BUILD_GROUP_SIZE) + 1;
  return { id: "builds:" + number, title: "第 " + number + " 组" };
}

export const skillGroup = { id: "skills", title: "阴阳师技能" };

export function orderLabel(first: number | undefined, count: number) {
  if (first === undefined) return count + " 位";
  return count === 1 ? String(first) : first + "–" + (first + count - 1);
}

type ConfigSection = {
  id: string;
  title: string;
  /** Imported teams already represent multiple members in the workspace tree. */
  size?: number;
  master?: boolean;
};

/** One row per group, shared by the workspace and the editor's filter list. */
export function configGroupRows<T>(
  items: readonly T[],
  describe: (item: T) => ConfigSection,
) {
  const groups = new Map<
    string,
    { id: string; title: string; first?: number; count: number; items: T[] }
  >();
  let position = 1;
  for (const item of items) {
    const { id, title, size = 1, master } = describe(item);
    let group = groups.get(id);
    if (!group) {
      group = {
        id,
        title,
        first: master || !size ? undefined : position,
        count: 0,
        items: [],
      };
      groups.set(id, group);
    }
    group.items.push(item);
    group.count += size;
    if (!master) position += size;
  }
  return [...groups.values()].map((group) => ({
    ...group,
    range: group.count ? orderLabel(group.first, group.count) : "",
  }));
}
