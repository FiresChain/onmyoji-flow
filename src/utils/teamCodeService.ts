import jsQR from "jsqr";
import { projectTeamCodeFormation } from "@/utils/teamCodeProjection";

const DEFAULT_TEAM_CODE_SERVICE_URL =
  "http://127.0.0.1:8787/onmyoji/v1/team-code/decode";
const PRODUCTION_TEAM_CODE_SERVICE_URL =
  "https://api.fireschain.org/onmyoji/v1/team-code/decode";

// At most four batch POSTs per 10 seconds, leaving room for CORS preflight.
const BATCH_REQUEST_INTERVAL_MS = 2_600;
const BATCH_RATE_LIMIT_COOLDOWN_MS = 10_400;

export const TEAM_CODE_SERVICE_URL =
  (import.meta.env.VITE_TEAM_CODE_SERVICE_URL as string | undefined)?.trim() ||
  DEFAULT_TEAM_CODE_SERVICE_URL;

type UnknownRecord = Record<string, unknown>;
type TeamCodeConvertOptions = {
  serviceUrl?: string;
  formationValidation?: boolean;
  signal?: AbortSignal;
};
type TeamCodeBatchOptions = TeamCodeConvertOptions & {
  onRateLimit?: (retryAt: number) => void;
};

const normalizeText = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const readErrorMessageFromPayload = (payload: unknown): string => {
  if (!payload || typeof payload !== "object") return "";
  const record = payload as UnknownRecord;
  return normalizeText(record.error) || normalizeText(record.message);
};

const pickImportSource = (payload: unknown): UnknownRecord | null => {
  if (!payload || typeof payload !== "object") return null;
  const root = payload as UnknownRecord;
  const candidates = [root, root.data, root.root, root.payload].filter(
    (candidate): candidate is UnknownRecord =>
      candidate !== null && typeof candidate === "object",
  );
  return (
    candidates.find(
      ({ formation }) => formation && typeof formation === "object",
    ) ??
    candidates.find(({ fileList }) => Array.isArray(fileList)) ??
    null
  );
};

const createImageElementFromFile = (file: File): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("无法读取二维码图片，请确认图片格式正确"));
    };
    image.src = url;
  });
};

const extractImageData = (image: HTMLImageElement, scale = 1): ImageData => {
  const width = Math.max(1, Math.floor(image.naturalWidth * scale));
  const height = Math.max(1, Math.floor(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("浏览器无法创建 Canvas 2D 上下文");
  }
  context.drawImage(image, 0, 0, width, height);
  return context.getImageData(0, 0, width, height);
};

const decodeQrPixels = (pixels: ImageData): string =>
  normalizeText(
    jsQR(pixels.data, pixels.width, pixels.height, {
      inversionAttempts: "attemptBoth",
    })?.data,
  );

const cropQrPixels = (
  pixels: ImageData,
  left: number,
  top: number,
  size: number,
  scale: number,
): ImageData => {
  const width = size * scale;
  const data = new Uint8ClampedArray(width * width * 4);
  for (let y = 0; y < width; y++) {
    const sourceY = top + Math.floor(y / scale);
    for (let x = 0; x < width; x++) {
      const sourceX = left + Math.floor(x / scale);
      const sourceOffset = (sourceY * pixels.width + sourceX) * 4;
      const targetOffset = (y * width + x) * 4;
      data[targetOffset] = pixels.data[sourceOffset];
      data[targetOffset + 1] = pixels.data[sourceOffset + 1];
      data[targetOffset + 2] = pixels.data[sourceOffset + 2];
      data[targetOffset + 3] = pixels.data[sourceOffset + 3];
    }
  }
  return { data, width, height: width, colorSpace: "srgb" } as ImageData;
};

// Retry the footer QR of a card without enlarging the entire exported image.
// For a stacked export, compare its last card with a card near the middle.
export const decodeTeamCodeFromQrPixels = (
  pixels: ImageData,
  wholeImageCode = "",
): string => {
  const size = Math.min(640, pixels.width, pixels.height);
  if (size < 240) return wholeImageCode;
  const codes = new Set<string>(wholeImageCode ? [wholeImageCode] : []);
  const tops = [pixels.height - size];
  if (pixels.height > pixels.width * 2) {
    tops.push(Math.max(0, Math.floor(pixels.height / 2) - size));
  }
  for (const top of tops) {
    for (const scale of [1, 2]) {
      const crop = cropQrPixels(pixels, pixels.width - size, top, size, scale);
      let decoded = decodeQrPixels(crop);
      // Downsampling a dense QR can leave gray edges. Retry only the local
      // copy at native resolution, keeping the source intact for enlargement.
      if (!decoded && scale === 1) {
        const { data } = crop;
        for (let i = 0; i < data.length; i += 4) {
          const gray = (data[i] + 2 * data[i + 1] + data[i + 2]) / 4;
          data[i] = data[i + 1] = data[i + 2] = gray < 128 ? 0 : 255;
        }
        decoded = decodeQrPixels(crop);
      }
      if (decoded) {
        codes.add(decoded);
        break;
      }
    }
    if (codes.size > 1) {
      throw new Error("图片包含多个不同二维码，请裁剪至单个阵容码二维码后导入");
    }
  }
  return codes.values().next().value ?? "";
};

// 前端仅负责二维码图片识别为字符串，不做阵容码协议解析
export const decodeTeamCodeFromQrImage = async (
  file: File,
): Promise<string> => {
  if (!file) {
    throw new Error("请选择二维码图片");
  }

  const image = await createImageElementFromFile(file);
  const baseScale = Math.min(
    1,
    Math.sqrt(6_000_000 / (image.naturalWidth * image.naturalHeight)),
  );
  const scales = [baseScale, baseScale * 0.75, baseScale * 0.5];
  let original: ImageData | null = null;
  let wholeImageCode = "";

  for (const scale of scales) {
    const imageData = extractImageData(image, scale);
    if (!original) original = imageData;
    const rawValue = decodeQrPixels(imageData);
    if (rawValue) {
      wholeImageCode = rawValue;
      if (image.naturalHeight <= image.naturalWidth * 2) return rawValue;
      break;
    }
  }

  if (original) {
    const rawValue = decodeTeamCodeFromQrPixels(original, wholeImageCode);
    if (rawValue) return rawValue;
  }

  throw new Error("未识别到有效二维码，请确认图片清晰且仅包含一个阵容码二维码");
};

const resolveServiceUrl = (options?: TeamCodeConvertOptions) =>
  normalizeText(options?.serviceUrl) || TEAM_CODE_SERVICE_URL;

const requestTeamCode = (
  teamCode: string,
  serviceUrl: string,
  options?: TeamCodeConvertOptions,
) => {
  const normalizedTeamCode = normalizeText(teamCode);
  if (!normalizedTeamCode) {
    throw new Error("请输入阵容码");
  }

  const requestBody: Record<string, unknown> = { teamCode: normalizedTeamCode };
  if (options?.formationValidation === true) {
    requestBody.formationValidation = true;
  }

  return fetch(serviceUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(requestBody),
    ...(options?.signal && { signal: options.signal }),
  });
};

const readTeamCodeResponse = async (
  response: Response,
  signal?: AbortSignal,
): Promise<UnknownRecord> => {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch (error) {
    signal?.throwIfAborted();
    console.error("解析后端响应失败:", error);
    throw new Error("阵容码服务返回了非 JSON 响应");
  }

  if (!response.ok) {
    const errorMessage = readErrorMessageFromPayload(payload);
    throw new Error(errorMessage || "阵容码解析失败");
  }

  const source = pickImportSource(payload);
  if (!source) {
    throw new Error("阵容码解析成功，但响应不包含成员数据或可导入画布");
  }
  return source;
};

export const fetchTeamCodeImportSource = async (
  teamCode: string,
  options?: TeamCodeConvertOptions,
): Promise<UnknownRecord> =>
  readTeamCodeResponse(
    await requestTeamCode(teamCode, resolveServiceUrl(options), options),
    options?.signal,
  );

const waitForBatchRequest = async (readyAt: number, signal?: AbortSignal) => {
  signal?.throwIfAborted();
  for (
    let delay = readyAt - Date.now();
    delay > 0;
    delay = readyAt - Date.now()
  ) {
    await new Promise<void>((resolve, reject) => {
      const abort = () => {
        clearTimeout(timer);
        reject(signal?.reason);
      };
      const timer = setTimeout(
        () => {
          signal?.removeEventListener("abort", abort);
          resolve();
        },
        Math.min(delay, 2_147_483_647),
      );
      signal?.addEventListener("abort", abort, { once: true });
    });
    signal?.throwIfAborted();
  }
};

const getBatchRetryAt = (response: Response) => {
  const now = Date.now();
  const retryAfter = response.headers.get("Retry-After")?.trim() ?? "";
  const retryAt = /^\d+$/.test(retryAfter)
    ? now + Number(retryAfter) * 1_000
    : Date.parse(retryAfter);

  return Number.isFinite(retryAt)
    ? retryAt
    : now + BATCH_RATE_LIMIT_COOLDOWN_MS;
};

export const createTeamCodeBatchDecoder = () => {
  let queue = Promise.resolve();
  let nextRequestAt = 0;
  let retryAt = 0;

  return async (teamCode: string, options?: TeamCodeBatchOptions) => {
    const serviceUrl = resolveServiceUrl(options);
    if (serviceUrl !== PRODUCTION_TEAM_CODE_SERVICE_URL) {
      return fetchTeamCodeImportSource(teamCode, options);
    }

    const signal = options?.signal;
    const request = async () => {
      await waitForBatchRequest(Math.max(nextRequestAt, retryAt), signal);
      signal?.throwIfAborted();
      nextRequestAt = Date.now() + BATCH_REQUEST_INTERVAL_MS;
      return requestTeamCode(teamCode, serviceUrl, options);
    };
    const noteRateLimit = (response: Response) => {
      retryAt = Math.max(nextRequestAt, getBatchRetryAt(response));
      options?.onRateLimit?.(retryAt);
    };

    const result = queue.then(async () => {
      signal?.throwIfAborted();
      if (retryAt > Date.now()) options?.onRateLimit?.(retryAt);

      let response = await request();
      if (response.status === 429) {
        noteRateLimit(response);
        response = await request();
        if (response.status === 429) {
          noteRateLimit(response);
          const seconds = Math.ceil((retryAt - Date.now()) / 1_000);
          throw new Error(`阵容码请求过于频繁，请在 ${seconds} 秒后重试`);
        }
      }
      return readTeamCodeResponse(response, signal);
    });

    queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };
};

export const projectTeamCodeImportSource = (
  source: UnknownRecord,
  options?: TeamCodeConvertOptions,
) =>
  source.formation
    ? (projectTeamCodeFormation(source, options) as unknown as UnknownRecord)
    : source;

// Worker 解码阵容码；Flow 使用 R2 素材目录生成 RootDocument。
export const convertTeamCodeToRootDocument = async (
  teamCode: string,
  options?: TeamCodeConvertOptions,
): Promise<UnknownRecord> =>
  projectTeamCodeImportSource(
    await fetchTeamCodeImportSource(teamCode, options),
    options,
  );
