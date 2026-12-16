import encoder from "qrcode";

type ErrorCorrectionLevel = "M" | "L";

interface QrCodeEncoder {
  create(
    text: string,
    options: { errorCorrectionLevel: ErrorCorrectionLevel },
  ): { modules: { size: number } };
  toDataURL(
    text: string,
    options: {
      errorCorrectionLevel: ErrorCorrectionLevel;
      margin: number;
      scale: number;
      type: "image/png";
    },
  ): Promise<string>;
}

export async function createTeamCodeQr(code: string) {
  if (!code.trim()) throw new Error("请输入阵容码");

  const qrCode: QrCodeEncoder = encoder;
  let errorCorrectionLevel: ErrorCorrectionLevel = "M";
  let symbol;
  try {
    symbol = qrCode.create(code, { errorCorrectionLevel });
  } catch {
    // Lower error correction fits longer team codes into one QR symbol.
    errorCorrectionLevel = "L";
    symbol = qrCode.create(code, { errorCorrectionLevel });
  }

  const margin = 4;
  // Keep each module an integer number of pixels, even for dense QR codes.
  const modules = symbol.modules.size + 2 * margin;
  const scale = Math.round(900 / modules);
  const url = await qrCode.toDataURL(code, {
    errorCorrectionLevel,
    margin,
    scale,
    type: "image/png",
  });
  return { url, modules };
}

export const createTeamCodeQrDataUrl = async (code: string): Promise<string> =>
  (await createTeamCodeQr(code)).url;
