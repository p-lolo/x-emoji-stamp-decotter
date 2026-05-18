import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Github } from "lucide-react";
import {
  EditorCanvas,
  type EditorCanvasHandle,
} from "./components/EditorCanvas";
import { Header } from "./components/Header";
import { PhotoPicker } from "./components/PhotoPicker";
import {
  ShareActions,
  type ShareGuidance,
} from "./components/ShareActions";
import { downloadBlob } from "./utils/exportImage";
import {
  getExportQualityOption,
  type ExportQualityId,
} from "./utils/exportQuality";

const EXPORT_FILE_NAME = "x-emoji-stamp.png";

type DeviceType = "ios" | "android" | "desktop";

export function App() {
  const editorRef = useRef<EditorCanvasHandle | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exportErrorMessage, setExportErrorMessage] = useState<string | null>(
    null,
  );
  const [shareInfoMessage, setShareInfoMessage] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [selectedQualityId, setSelectedQualityId] =
    useState<ExportQualityId>("standard");

  const canUseFileShare = useMemo(() => {
    if (typeof navigator === "undefined" || typeof File === "undefined") {
      return false;
    }

    const testFile = new File([""], EXPORT_FILE_NAME, { type: "image/png" });
    return Boolean(navigator.canShare?.({ files: [testFile] }));
  }, []);

  const shareGuidance = useMemo(
    () => getShareGuidance(detectDeviceType(), canUseFileShare),
    [canUseFileShare],
  );

  useEffect(() => {
    return () => {
      if (photoUrl) {
        URL.revokeObjectURL(photoUrl);
      }
    };
  }, [photoUrl]);

  const replacePhotoUrl = useCallback((nextUrl: string | null) => {
    setPhotoUrl((currentUrl) => {
      if (currentUrl) {
        URL.revokeObjectURL(currentUrl);
      }

      return nextUrl;
    });
  }, []);

  const handlePhotoSelected = useCallback(
    (file: File | null) => {
      setErrorMessage(null);
      setExportErrorMessage(null);
      setShareInfoMessage(null);

      if (!file) {
        setPhotoName(null);
        replacePhotoUrl(null);
        return;
      }

      if (!file.type.startsWith("image/")) {
        setPhotoName(null);
        replacePhotoUrl(null);
        setErrorMessage("写真として読み込めるファイルを選んでください。");
        return;
      }

      const nextUrl = URL.createObjectURL(file);
      setPhotoName(file.name);
      replacePhotoUrl(nextUrl);
    },
    [replacePhotoUrl],
  );

  const handleImageError = useCallback(() => {
    setErrorMessage(
      "この写真をブラウザで読み込めませんでした。別の写真を選ぶか、端末側でJPEGまたはPNGに変換してから試してください。",
    );
    setPhotoName(null);
    replacePhotoUrl(null);
  }, [replacePhotoUrl]);

  const exportPngBlob = useCallback(async () => {
    if (!editorRef.current) {
      throw new Error("保存できる画像がありません。");
    }

    return editorRef.current.exportPngBlob(
      getExportQualityOption(selectedQualityId),
    );
  }, [selectedQualityId]);

  const handleSavePng = useCallback(async () => {
    setIsExporting(true);
    setExportErrorMessage(null);
    setShareInfoMessage(null);

    try {
      const blob = await exportPngBlob();
      downloadBlob(blob, EXPORT_FILE_NAME);
    } catch {
      setExportErrorMessage(
        "画像の保存に失敗しました。少し時間を置いてからもう一度試してください。",
      );
    } finally {
      setIsExporting(false);
    }
  }, [exportPngBlob]);

  const handleSharePng = useCallback(async () => {
    setIsExporting(true);
    setExportErrorMessage(null);
    setShareInfoMessage(null);

    try {
      const blob = await exportPngBlob();
      const file = new File([blob], EXPORT_FILE_NAME, { type: "image/png" });

      if (!navigator.canShare?.({ files: [file] })) {
        setShareInfoMessage(
          "このブラウザでは画像共有が使えません。画像を保存してから、Xアプリでその画像を選んでください。",
        );
        return;
      }

      await navigator.share({ files: [file], text: "" });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }

      setExportErrorMessage(
        "共有を開けませんでした。画像を保存してから、Xアプリでその画像を選んでください。",
      );
    } finally {
      setIsExporting(false);
    }
  }, [exportPngBlob]);

  return (
    <main className="app-shell">
      <Header />
      <div className="app-content">
        <PhotoPicker
          errorMessage={errorMessage}
          photoName={photoName}
          onPhotoSelected={handlePhotoSelected}
        />
        {photoUrl ? (
          <>
            <EditorCanvas
              ref={editorRef}
              photoName={photoName}
              photoUrl={photoUrl}
              onImageError={handleImageError}
            />
            <ShareActions
              canSave={Boolean(photoUrl)}
              canShare={canUseFileShare}
              errorMessage={exportErrorMessage}
              guidance={shareGuidance}
              infoMessage={shareInfoMessage}
              isSaving={isExporting}
              selectedQualityId={selectedQualityId}
              onQualityChange={setSelectedQualityId}
              onSave={handleSavePng}
              onShare={handleSharePng}
            />
          </>
        ) : null}
      </div>
      <footer className="app-footer">
        <a href="/privacy.html" target="_blank" rel="noreferrer">
          プライバシー
        </a>
        <a href="/terms.html" target="_blank" rel="noreferrer">
          利用規約・免責
        </a>
        <a
          aria-label="GitHubでソースコードを見る"
          className="app-footer-icon-link"
          href="https://github.com/p-lolo/x-emoji-stamp-decotter"
          target="_blank"
          rel="noreferrer"
        >
          <Github aria-hidden="true" size={18} />
        </a>
      </footer>
    </main>
  );
}

function detectDeviceType(): DeviceType {
  if (typeof navigator === "undefined") {
    return "desktop";
  }

  const userAgent = navigator.userAgent;
  const platform = navigator.platform;
  const isIpadOS =
    platform === "MacIntel" &&
    navigator.maxTouchPoints !== undefined &&
    navigator.maxTouchPoints > 1;

  if (/iPhone|iPad|iPod/.test(userAgent) || isIpadOS) {
    return "ios";
  }

  if (/Android/.test(userAgent)) {
    return "android";
  }

  return "desktop";
}

function getShareGuidance(
  deviceType: DeviceType,
  canUseFileShare: boolean,
): ShareGuidance {
  if (!canUseFileShare) {
    return {
      title: "この端末では「画像を保存」がおすすめです",
      description:
        "画質を選んでから画像を保存してください。保存後、Xアプリや投稿画面でその画像を選べます。",
      recommendedAction: "save",
      saveHelp: "端末に画像を残す",
      shareHelp: "この環境では使えません",
    };
  }

  if (deviceType === "ios") {
    return {
      title: "iPhone・iPadでは「Xなどに共有」がおすすめです",
      description:
        "画質を選んでから共有してください。共有シートが開いたらXを選ぶだけで、作成した画像を投稿画面に渡せます。",
      recommendedAction: "share",
      saveHelp: "あとで投稿したい時",
      shareHelp: "共有シートを開く",
    };
  }

  if (deviceType === "android") {
    return {
      title: "Androidでは「Xなどに共有」がおすすめです",
      description:
        "画質を選んでから共有してください。共有先の一覧でXを選ぶと、作成した画像を投稿画面に渡せます。",
      recommendedAction: "share",
      saveHelp: "ギャラリーに残す",
      shareHelp: "共有先を選ぶ",
    };
  }

  return {
    title: "スマホでは「Xなどに共有」、PCでは保存も便利です",
    description:
      "画質を選んでから保存・共有してください。PCで投稿する場合は、保存した画像をXの投稿画面へ追加する方法も使えます。",
    recommendedAction: "share",
    saveHelp: "PC投稿・保管向け",
    shareHelp: "共有先を選ぶ",
  };
}
