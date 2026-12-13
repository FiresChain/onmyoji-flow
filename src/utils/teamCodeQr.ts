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

export const createTeamCodeQrDataUrl = async (
  code: string,
): Promise<string> => {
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
  const scale = Math.round(900 / (symbol.modules.size + 2 * margin));
  return qrCode.toDataURL(code, {
    errorCorrectionLevel,
    margin,
    scale,
    type: "image/png",
  });
};
