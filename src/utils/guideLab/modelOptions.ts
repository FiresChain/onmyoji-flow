// Model lists do not consistently report capabilities. Filter obvious specialist
// IDs in the picker only; an unrecognized provider or a manual ID still works.
const specialist =
  /(?:^|[/:._-])(?:tts\d*|speech|audio|realtime|realtimepreview|transcri(?:be|ption)|whisper|stt|asr|embeddings?|rerank(?:er)?|moderation|dall-e|images?|sora|video|music|codex|computer-use|deep-research|search-preview|search-api|babbage|davinci)(?:$|[/:._-])/i;
const snapshot = /-20\d{2}-?(?:0[1-9]|1[0-2])-?(?:0[1-9]|[12]\d|3[01])$/;
const legacyGptSnapshot =
  /-(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?:-preview)?$/;

function version(id: string) {
  const [, major, minor] = /^gpt-(\d+)(?:\.(\d+))?/i.exec(id) ?? [];
  return Number(major || 0) * 1000 + Number(minor || 0);
}

export function guideModelOptions<T extends { id: string }>(
  rows: T[],
  defaultId: string,
  currentId = defaultId,
): T[] {
  const choices = new Map<string, T>();
  const dated = new Map<string, T>();
  for (const item of rows) {
    const { id } = item;
    if (!id || specialist.test(id)) continue;
    const family = /^gpt-/i.test(id)
      ? id.replace(snapshot, "").replace(legacyGptSnapshot, "")
      : id.replace(snapshot, "");
    if (family === id || id === currentId || id === defaultId) {
      choices.set(id, item);
    } else if (id > (dated.get(family)?.id ?? "")) {
      dated.set(family, item);
    }
  }
  // Some services only publish versioned IDs. Keep the latest one in that case.
  for (const [family, item] of dated) {
    if (!choices.has(family)) choices.set(item.id, item);
  }
  function rank(id: string) {
    if (id === defaultId) return -2;
    if (id === currentId) return -1;
    return /^(gpt-|o\d|deepseek-)/i.test(id) ? 0 : 1;
  }
  return [...choices.values()].sort(
    (a, b) => rank(a.id) - rank(b.id) || version(b.id) - version(a.id),
  );
}
