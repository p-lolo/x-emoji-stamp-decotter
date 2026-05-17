export type ExportQualityId = "original" | "standard" | "small";

export type ExportQualityOption = {
  id: ExportQualityId;
  label: string;
  selectLabel: string;
  description: string;
  sizeGuide: string;
  maxLongSide: number | null;
  isRecommended?: boolean;
};

export const EXPORT_QUALITY_OPTIONS: ExportQualityOption[] = [
  {
    id: "original",
    label: "高画質",
    selectLabel: "高画質（容量: 大）",
    description: "写真をできるだけきれいに残したい時向けです。",
    sizeGuide: "容量: 大",
    maxLongSide: null,
  },
  {
    id: "standard",
    label: "標準",
    selectLabel: "標準（おすすめ・容量: 中）",
    description: "X投稿や普段の共有に使いやすいバランスです。",
    sizeGuide: "容量: 中",
    maxLongSide: 2048,
    isRecommended: true,
  },
  {
    id: "small",
    label: "軽量",
    selectLabel: "軽量（容量: 小）",
    description: "通信量や保存容量を抑えたい時向けです。",
    sizeGuide: "容量: 小",
    maxLongSide: 1280,
  },
];

export function getExportQualityOption(qualityId: ExportQualityId) {
  return (
    EXPORT_QUALITY_OPTIONS.find((option) => option.id === qualityId) ??
    EXPORT_QUALITY_OPTIONS[0]
  );
}
