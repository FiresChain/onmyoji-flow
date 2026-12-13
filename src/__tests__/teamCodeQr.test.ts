import jsQR from "jsqr";
import { PNG } from "pngjs";
import { createTeamCodeQrDataUrl } from "@/utils/teamCodeQr";
import { decodeTeamCodeFromQrPixels } from "@/utils/teamCodeService";

declare const Buffer: {
  from(input: string, encoding: "base64"): Uint8Array;
};

describe("createTeamCodeQrDataUrl", () => {
  it.each([
    ["ordinary", "#TA#" + "x91/8X9_oP2+".repeat(34) + "="],
    ["long", "#TA#" + "a".repeat(2500)],
  ])("encodes the original %s team code in a PNG", async (_example, code) => {
    const dataUrl = await createTeamCodeQrDataUrl(code);
    expect(dataUrl).toMatch(/^data:image\/png;base64,/);

    const { data, width, height } = PNG.sync.read(
      Buffer.from(dataUrl.split(",")[1], "base64"),
    );
    expect(width).toBe(height);
    expect(width).toBeGreaterThanOrEqual(800);
    expect(width).toBeLessThanOrEqual(1000);
    expect(jsQR(new Uint8ClampedArray(data), width, height)?.data).toBe(code);
  });
});

const cardWithQr = (
  qrImages: Array<{ image: PNG; top: number }>,
  height: number,
  width = 1087,
): ImageData => {
  const data = new Uint8ClampedArray(width * height * 4);
  data.fill(255);
  const qrSize = 304;
  const left = width - qrSize - 24;
  for (const { image, top } of qrImages) {
    for (let y = 0; y < qrSize; y++) {
      for (let x = 0; x < qrSize; x++) {
        const source =
          (Math.floor((y * image.height) / qrSize) * image.width +
            Math.floor((x * image.width) / qrSize)) *
          4;
        const target = ((top + y) * width + left + x) * 4;
        data.set(image.data.subarray(source, source + 4), target);
      }
    }
  }
  return { data, width, height, colorSpace: "srgb" } as ImageData;
};

const qrImageFor = async (code: string): Promise<PNG> =>
  PNG.sync.read(
    Buffer.from((await createTeamCodeQrDataUrl(code)).split(",")[1], "base64"),
  );

describe("exported card QR scan", () => {
  it("recovers a low-contrast crop without modifying the original pixels", async () => {
    const code = "#TA#" + "x91/8X9_oP2+".repeat(32);
    const image = await qrImageFor(code);
    const crop = cardWithQr([{ image, top: 24 }], 352, 352);
    const { data } = crop;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = data[i + 1] = data[i + 2] = data[i] ? 144 : 112;
    }
    const original = data.slice();
    expect(decodeTeamCodeFromQrPixels(crop)).toBe(code);
    expect(data.every((value, index) => value === original[index])).toBe(true);
  });

  it("reads one dense QR from a card footer", async () => {
    const code = "#TA#" + "x91/8X9_oP2+".repeat(54);
    const image = await qrImageFor(code);
    const card = cardWithQr([{ image, top: 1080 }], 1450);

    expect(decodeTeamCodeFromQrPixels(card)).toBe(code);
  });

  it("asks for a crop when a stacked export has different QR codes", async () => {
    const first = "#TA#" + "x91/8X9_oP2+".repeat(34);
    const second = "#TA#" + "y82/7Y8_pQ3+".repeat(34);
    const card = cardWithQr(
      [
        { image: await qrImageFor(first), top: 1080 },
        { image: await qrImageFor(second), top: 2520 },
      ],
      2900,
    );

    expect(() => decodeTeamCodeFromQrPixels(card)).toThrow("多个不同二维码");
  });
});
