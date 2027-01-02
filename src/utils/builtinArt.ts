const prefix = import.meta.env.BASE_URL + "theme-art/";
const file = /^(?:pvpArt|originals\/art)\/[\w-]+\.(?:webp|png)$/;
const artwork = new Map<
  string,
  { url: string; preview?: string; version: string }
>();

// The standalone build registers URLs, never image bytes. An embed still uses data URLs.
export function registerArt(
  name: string,
  digest: string,
  version: string,
  thumb?: string,
) {
  const url = prefix + "v1/" + digest + "/" + name;
  const preview = thumb && prefix + "v1/" + thumb + "/previews/" + name;
  artwork.set(name, { url, preview, version });
  return url;
}

function nameOf(value: unknown) {
  if (typeof value !== "string" || !value.startsWith(prefix)) return;
  const relative = value.slice(prefix.length);
  const name =
    relative.match(/^v1\/[a-f0-9]{20}\/(.+)$/)?.[1] ??
    relative.match(/^(.+)\?v=[a-f0-9]+-[a-f0-9]+$/)?.[1];
  return name && file.test(name) ? name : undefined;
}

export function isBuiltinArt(value: unknown): value is string {
  return !!nameOf(value);
}

export function currentArt(value: string) {
  return artwork.get(nameOf(value) ?? "")?.url ?? value;
}

export function previewArt(value: string) {
  return artwork.get(nameOf(value) ?? "")?.preview ?? value;
}

export function inlineVersion(value: string) {
  const name = nameOf(value);
  if (!name) return;
  return value.split("?v=")[1] ?? artwork.get(name)?.version;
}
