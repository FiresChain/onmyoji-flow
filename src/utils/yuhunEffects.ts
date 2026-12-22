import { formationEffectChoices } from "./formationDictionary";

// Two-piece effects are not soul set IDs. Retain the same identity as the
// game-code adapter so a visual choice can never be encoded as a new set.
const badges: Record<number, [string, string, string]> = {
  0: ["攻击", "#ea4244", "#861527"],
  1: ["暴击", "#ef7040", "#973018"],
  2: ["暴伤", "#c84320", "#701812"],
  4: ["命中", "#42b477", "#0e694c"],
  5: ["抵抗", "#32a7c6", "#166392"],
  6: ["生命", "#b866ce", "#713391"],
  7: ["防御", "#dc568c", "#99204b"],
};

// Keep the diamond and both characters together even at badge size. Embed the
// artwork so saved tabs and image exports need no extra asset request.
function diamond([letters, light, dark]: (typeof badges)[number]) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
    <defs><linearGradient id="g" x2=".36" y2="1">
      <stop stop-color="${light}"/><stop offset="1" stop-color="${dark}"/>
    </linearGradient></defs>
    <path d="M60 3 117 60 60 117 3 60Z" fill="url(#g)" stroke="#7a4d32" stroke-width="3"/>
    <path d="M60 6 114 60 60 114 6 60Z" fill="none" stroke="#e6be8e" stroke-width="3"/>
    <path d="M60 11 109 60 60 109 11 60Z" fill="none" stroke="#502612" stroke-opacity=".6" stroke-width="2"/>
    <g font-family="Kaiti SC,STKaiti,KaiTi,Songti SC,serif" font-size="54" font-weight="bold" fill="#ffebbe" stroke="#442823" stroke-width="6" stroke-linejoin="round" paint-order="stroke" text-anchor="middle">
      <text x="37" y="67">${letters[0]}</text><text x="82" y="92">${letters[1]}</text>
    </g>
  </svg>`;
  return (
    "data:image/svg+xml;base64," +
    btoa(String.fromCharCode(...new TextEncoder().encode(svg)))
  );
}

const assets = new Map(
  formationEffectChoices.map(([effectId, name]) => {
    const id = `team-code-two-piece-effect-${effectId}`;
    return [
      effectId,
      {
        id,
        assetId: "yuhun:" + id,
        name,
        library: "yuhun" as const,
        shortName: badges[effectId][0],
        type: "team-code-two-piece-effect",
        avatar: diamond(badges[effectId]),
      },
    ] as const;
  }),
);

export function effectAsset(id: number) {
  return assets.get(id);
}

export const twoPieceAssets = [...assets.values()];
