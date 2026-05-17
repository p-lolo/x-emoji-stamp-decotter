import { Download, Share2 } from "lucide-react";
import {
  EXPORT_QUALITY_OPTIONS,
  getExportQualityOption,
  type ExportQualityId,
} from "../utils/exportQuality";

export type ShareGuidance = {
  title: string;
  description: string;
  shareHelp: string;
  saveHelp: string;
  recommendedAction: "share" | "save";
};

type ShareActionsProps = {
  canSave: boolean;
  canShare: boolean;
  errorMessage: string | null;
  guidance: ShareGuidance;
  infoMessage: string | null;
  isSaving: boolean;
  selectedQualityId: ExportQualityId;
  onQualityChange: (qualityId: ExportQualityId) => void;
  onSave: () => void;
  onShare: () => void;
};

export function ShareActions({
  canSave,
  canShare,
  errorMessage,
  guidance,
  infoMessage,
  isSaving,
  selectedQualityId,
  onQualityChange,
  onSave,
  onShare,
}: ShareActionsProps) {
  const selectedQuality = getExportQualityOption(selectedQualityId);

  return (
    <section className="share-panel" aria-labelledby="share-title">
      <div className="share-copy">
        <p className="step-label">STEP 3</p>
        <h2 id="share-title">保存・共有</h2>
        <p>{guidance.description}</p>
      </div>

      <div className="export-quality-settings">
        <label className="export-quality-label" htmlFor="export-quality">
          画質
        </label>
        <div className="export-quality-control">
          <select
            className="export-quality-select"
            id="export-quality"
            value={selectedQualityId}
            onChange={(event) =>
              onQualityChange(event.target.value as ExportQualityId)
            }
          >
            {EXPORT_QUALITY_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.selectLabel}
              </option>
            ))}
          </select>
          <p className="export-quality-summary">
            {selectedQuality.description}
          </p>
        </div>
      </div>

      <div className="action-row">
        <button
          className="share-primary-button"
          type="button"
          disabled={!canShare || isSaving}
          onClick={onShare}
        >
          <Share2 aria-hidden="true" size={19} />
          <span className="action-button-copy">
            <span>
              Xなどに共有
              {guidance.recommendedAction === "share" ? (
                <small className="recommended-label">おすすめ</small>
              ) : null}
            </span>
            <small>{guidance.shareHelp}</small>
          </span>
        </button>
        <button
          className={canShare ? "save-secondary-button" : "primary-save-button"}
          type="button"
          disabled={!canSave || isSaving}
          onClick={onSave}
        >
          <Download aria-hidden="true" size={19} />
          <span className="action-button-copy">
            <span>
              {isSaving ? "画像を作成中" : "画像を保存"}
              {guidance.recommendedAction === "save" ? (
                <small className="recommended-label">おすすめ</small>
              ) : null}
            </span>
            <small>{guidance.saveHelp}</small>
          </span>
        </button>
      </div>

      <div className="share-guidance" aria-live="polite">
        <strong>{guidance.title}</strong>
        <span>
          Xに投稿したいときは、共有シートでXを選ぶか、保存した画像をXアプリで選んでください。
        </span>
      </div>
      {infoMessage ? <p className="info-message">{infoMessage}</p> : null}
      {errorMessage ? <p className="error-message">{errorMessage}</p> : null}
    </section>
  );
}
