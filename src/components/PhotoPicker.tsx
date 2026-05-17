import { ImagePlus, RefreshCw } from "lucide-react";
import type { ChangeEvent } from "react";

type PhotoPickerProps = {
  errorMessage: string | null;
  photoName: string | null;
  onPhotoSelected: (file: File | null) => void;
};

export function PhotoPicker({
  errorMessage,
  photoName,
  onPhotoSelected,
}: PhotoPickerProps) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onPhotoSelected(event.target.files?.[0] ?? null);
  };

  return (
    <section
      className={photoName ? "panel photo-panel photo-panel-compact" : "panel photo-panel"}
      aria-labelledby="photo-picker-title"
    >
      <div className="photo-picker-copy">
        <p className="step-label">STEP 1</p>
        <h2 id="photo-picker-title">
          {photoName ? "選択中の写真" : "まず写真を選んでください"}
        </h2>
        {photoName ? (
          <p className="selected-photo-name" title={photoName}>
            {photoName}
          </p>
        ) : null}
        {!photoName ? (
          <>
            <p>
              スタンプを重ねた画像を、この画面だけで作成します。
              写真を選ぶと、すぐに編集を始められます。
            </p>
            <p className="privacy-note">
              選んだ写真はブラウザ内で読み込みます。アプリ側で写真を保管したり、
              自動で投稿したりすることはありません。
            </p>
          </>
        ) : null}
      </div>
      <label className="upload-target">
        {photoName ? (
          <RefreshCw aria-hidden="true" size={18} />
        ) : (
          <ImagePlus aria-hidden="true" size={24} />
        )}
        <span>{photoName ? "写真を変更" : "写真を選ぶ"}</span>
        <input
          type="file"
          accept="image/*"
          aria-label={photoName ? "写真を変更" : "写真を選ぶ"}
          onChange={handleChange}
        />
      </label>
      {errorMessage ? <p className="error-message">{errorMessage}</p> : null}
    </section>
  );
}
