import type Konva from "konva";

type ExportOptions = {
  pixelRatio?: number;
};

export async function stageToPngBlob(
  stage: Konva.Stage,
  options: ExportOptions = {},
) {
  const dataUrl = stage.toDataURL({
    mimeType: "image/png",
    pixelRatio: options.pixelRatio ?? 1,
  });

  return dataUrlToBlob(dataUrl);
}

export function downloadBlob(blob: Blob, fileName: string) {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = objectUrl;
  link.download = fileName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}

function dataUrlToBlob(dataUrl: string) {
  const [metadata, base64Data] = dataUrl.split(",");

  if (!metadata || !base64Data) {
    throw new Error("PNGデータの生成に失敗しました。");
  }

  const mimeType = metadata.match(/data:(.*?);base64/)?.[1] ?? "image/png";
  const binary = atob(base64Data);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return new Blob([bytes], { type: mimeType });
}
