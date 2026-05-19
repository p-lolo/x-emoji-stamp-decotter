import {
  forwardRef,
  type MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type Konva from "konva";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  SlidersHorizontal,
  SmilePlus,
  Trash2,
  X,
} from "lucide-react";
import {
  Image as KonvaImage,
  Layer,
  Stage,
  Text,
  Transformer,
} from "react-konva";
import {
  ALL_EMOJI_SECTIONS,
  EMOJI_CATEGORIES,
  type EmojiCategoryId,
} from "../data/emojiCategories";
import {
  EMOJI_DESIGNS,
  getTwemojiUrl,
  type EmojiDesignId,
} from "../data/emojiDesigns";
import { stageToPngBlob } from "../utils/exportImage";
import type { ExportQualityOption } from "../utils/exportQuality";

type EditorCanvasProps = {
  photoName: string | null;
  photoUrl: string | null;
  onImageError: () => void;
};

export type EditorCanvasHandle = {
  exportPngBlob: (quality: ExportQualityOption) => Promise<Blob>;
};

type CanvasSize = {
  width: number;
  height: number;
};

type EmojiStamp = {
  id: string;
  emoji: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
};

type ImageAdjustments = {
  brightness: number;
  contrast: number;
  highlights: number;
  saturation: number;
  shadows: number;
};

type ImageAdjustmentPanelId = "crop" | "tone" | null;

type CropAspectId = "original" | "square" | "portrait45" | "portrait34" | "wide";

type CropSettings = {
  aspectId: CropAspectId;
  offsetX: number;
  offsetY: number;
  zoom: number;
};

type CropRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type CropDisplayMapping = {
  cropRect: CropRect;
  imageStageSize: CanvasSize;
};

type TouchPoint = {
  x: number;
  y: number;
};

type StampTouchGesture = {
  stampId: string;
  startAngle: number;
  startCenter: TouchPoint;
  startDistance: number;
  startRotation: number;
  startScale: number;
  startX: number;
  startY: number;
};

type BaseTouchGesture = {
  focalX: number;
  focalY: number;
  startCenter: TouchPoint;
  startDistance: number;
  startScale: number;
};

type BackgroundStampDragGesture = {
  hasMoved: boolean;
  stampId: string;
  startPoint: TouchPoint;
  startX: number;
  startY: number;
};

const FALLBACK_SIZE: CanvasSize = { width: 320, height: 240 };
const DEFAULT_PRECISION_VIEW = { scale: 1, x: 0, y: 0 };
const MIN_PRECISION_SCALE = 1;
const MIN_RUBBER_BAND_SCALE = 0.84;
const MAX_PRECISION_SCALE = 4;
const INITIAL_STAMP_SIZE = 68;
const MIN_STAMP_SIZE = 24;
const STAMP_NODE_ID_PREFIX = "emoji-stamp-";
const RECENT_EMOJI_KEY = "x-emoji-stamp-recent-emojis";
const RECENT_EMOJI_LIMIT = 18;
const EMOJI_DESIGN_KEY = "x-emoji-stamp-emoji-design";
const DEFAULT_IMAGE_ADJUSTMENTS: ImageAdjustments = {
  brightness: 0,
  contrast: 0,
  highlights: 0,
  saturation: 0,
  shadows: 0,
};

const DEFAULT_CROP_SETTINGS: CropSettings = {
  aspectId: "original",
  offsetX: 0,
  offsetY: 0,
  zoom: 0,
};

const IMAGE_ADJUSTMENT_CONTROLS: Array<{
  id: keyof ImageAdjustments;
  label: string;
}> = [
  { id: "brightness", label: "明るさ" },
  { id: "contrast", label: "コントラスト" },
  { id: "saturation", label: "彩度" },
  { id: "highlights", label: "ハイライト" },
  { id: "shadows", label: "シャドウ" },
];

const CROP_ASPECT_OPTIONS: Array<{
  id: CropAspectId;
  label: string;
  ratio: number | null;
}> = [
  { id: "original", label: "元の比率", ratio: null },
  { id: "square", label: "正方形", ratio: 1 },
  { id: "portrait45", label: "縦長 4:5", ratio: 4 / 5 },
  { id: "portrait34", label: "縦長 3:4", ratio: 3 / 4 },
  { id: "wide", label: "横長 16:9", ratio: 16 / 9 },
];

export const EditorCanvas = forwardRef<EditorCanvasHandle, EditorCanvasProps>(
  function EditorCanvas({ photoName, photoUrl, onImageError }, ref) {
    const frameRef = useRef<HTMLDivElement | null>(null);
    const precisionCanvasRef = useRef<HTMLDivElement | null>(null);
    const stageRef = useRef<Konva.Stage | null>(null);
    const previousCropDisplayMappingRef =
      useRef<CropDisplayMapping | null>(null);
    const touchGestureRef = useRef<StampTouchGesture | null>(null);
    const baseTouchGestureRef = useRef<BaseTouchGesture | null>(null);
    const backgroundStampDragRef =
      useRef<BackgroundStampDragGesture | null>(null);
    const precisionSettleAnimationRef = useRef<number | null>(null);
    const ignoreNextTapRef = useRef(false);
    const [frameWidth, setFrameWidth] = useState(FALLBACK_SIZE.width);
    const [precisionCanvasSize, setPrecisionCanvasSize] =
      useState<CanvasSize>(FALLBACK_SIZE);
    const [image, setImage] = useState<HTMLImageElement | null>(null);
    const [adjustedImage, setAdjustedImage] =
      useState<HTMLImageElement | HTMLCanvasElement | null>(null);
    const [imageAdjustments, setImageAdjustments] = useState<ImageAdjustments>(
      DEFAULT_IMAGE_ADJUSTMENTS,
    );
    const [draftImageAdjustments, setDraftImageAdjustments] =
      useState<ImageAdjustments>(DEFAULT_IMAGE_ADJUSTMENTS);
    const [cropSettings, setCropSettings] =
      useState<CropSettings>(DEFAULT_CROP_SETTINGS);
    const [openImageAdjustmentPanel, setOpenImageAdjustmentPanel] =
      useState<ImageAdjustmentPanelId>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [hasError, setHasError] = useState(false);
    const [stamps, setStamps] = useState<EmojiStamp[]>([]);
    const [selectedStampId, setSelectedStampId] = useState<string | null>(null);
    const [isPrecisionEditOpen, setIsPrecisionEditOpen] = useState(false);
    const [precisionView, setPrecisionView] = useState(DEFAULT_PRECISION_VIEW);
    const [isEmojiSheetOpen, setIsEmojiSheetOpen] = useState(false);
    const [emojiDesignId, setEmojiDesignId] = useState<EmojiDesignId>(() =>
      loadEmojiDesignId(),
    );
    const [activeCategoryId, setActiveCategoryId] =
      useState<EmojiCategoryId>("おすすめ");
    const [recentEmojis, setRecentEmojis] = useState<string[]>(() =>
      loadRecentEmojis(),
    );

    useEffect(() => {
      const frame = frameRef.current;

      if (!frame) {
        return;
      }

      const updateFrameWidth = () => {
        setFrameWidth(Math.max(1, Math.floor(frame.clientWidth)));
      };

      updateFrameWidth();

      const observer = new ResizeObserver(updateFrameWidth);
      observer.observe(frame);

      return () => observer.disconnect();
    }, []);

    useEffect(() => {
      setStamps([]);
      setSelectedStampId(null);
      setIsPrecisionEditOpen(false);
      setPrecisionView(DEFAULT_PRECISION_VIEW);
      setImageAdjustments(DEFAULT_IMAGE_ADJUSTMENTS);
      setDraftImageAdjustments(DEFAULT_IMAGE_ADJUSTMENTS);
      setCropSettings(DEFAULT_CROP_SETTINGS);
      setOpenImageAdjustmentPanel(null);

      if (!photoUrl) {
        setImage(null);
        setAdjustedImage(null);
        setIsLoading(false);
        setHasError(false);
        return;
      }

      let isActive = true;
      const nextImage = new window.Image();

      setImage(null);
      setHasError(false);
      setIsLoading(true);

      nextImage.onload = () => {
        if (!isActive) {
          return;
        }

        setImage(nextImage);
        setAdjustedImage(nextImage);
        setIsLoading(false);
      };

      nextImage.onerror = () => {
        if (!isActive) {
          return;
        }

        setImage(null);
        setIsLoading(false);
        setHasError(true);
        onImageError();
      };

      nextImage.src = photoUrl;

      return () => {
        isActive = false;
      };
    }, [onImageError, photoUrl]);

    useEffect(() => {
      const precisionCanvas = precisionCanvasRef.current;

      if (!precisionCanvas) {
        return;
      }

      const updatePrecisionCanvasSize = () => {
        const rect = precisionCanvas.getBoundingClientRect();

        setPrecisionCanvasSize({
          width: Math.max(1, Math.round(rect.width)),
          height: Math.max(1, Math.round(rect.height)),
        });
      };

      updatePrecisionCanvasSize();

      if (typeof ResizeObserver === "undefined") {
        window.addEventListener("resize", updatePrecisionCanvasSize);
        return () =>
          window.removeEventListener("resize", updatePrecisionCanvasSize);
      }

      const observer = new ResizeObserver(updatePrecisionCanvasSize);
      observer.observe(precisionCanvas);

      return () => observer.disconnect();
    }, [isPrecisionEditOpen]);

    useEffect(() => {
      if (!image) {
        setAdjustedImage(null);
        return;
      }

      setAdjustedImage(applyImageAdjustments(image, imageAdjustments));
    }, [image, imageAdjustments]);

    const cropRect = useMemo<CropRect | null>(() => {
      if (!image) {
        return null;
      }

      return getCropRect(image, cropSettings);
    }, [cropSettings, image]);

    const imageStageSize = useMemo<CanvasSize>(() => {
      if (!image || !cropRect) {
        return FALLBACK_SIZE;
      }

      const aspectRatio = cropRect.width / cropRect.height;
      const width = frameWidth;
      const height = width / aspectRatio;

      return {
        width: Math.round(width),
        height: Math.round(height),
      };
    }, [cropRect, frameWidth, image]);

    const stageSize = isPrecisionEditOpen
      ? precisionCanvasSize
      : imageStageSize;

    const precisionBaseScale = useMemo(() => {
      if (!isPrecisionEditOpen) {
        return 1;
      }

      return Math.min(
        stageSize.width / imageStageSize.width,
        stageSize.height / imageStageSize.height,
      );
    }, [
      imageStageSize.height,
      imageStageSize.width,
      isPrecisionEditOpen,
      stageSize.height,
      stageSize.width,
    ]);

    const contentOffset = useMemo(
      () =>
        isPrecisionEditOpen
          ? {
              x: Math.round(
                (stageSize.width - imageStageSize.width * precisionBaseScale) /
                  2,
              ),
              y: Math.round(
                (stageSize.height -
                  imageStageSize.height * precisionBaseScale) /
                  2,
              ),
            }
          : { x: 0, y: 0 },
      [
        imageStageSize.height,
        imageStageSize.width,
        isPrecisionEditOpen,
        precisionBaseScale,
        stageSize.height,
        stageSize.width,
      ],
    );

    const editorViewScale = isPrecisionEditOpen
      ? precisionBaseScale * precisionView.scale
      : 1;

    const cancelPrecisionSettleAnimation = useCallback(() => {
      if (precisionSettleAnimationRef.current === null) {
        return;
      }

      cancelAnimationFrame(precisionSettleAnimationRef.current);
      precisionSettleAnimationRef.current = null;
    }, []);

    const settlePrecisionView = useCallback(
      (fromView: typeof DEFAULT_PRECISION_VIEW) => {
        cancelPrecisionSettleAnimation();

        const startedAt = performance.now();
        const duration = 260;

        const tick = (now: number) => {
          const progress = Math.min(1, (now - startedAt) / duration);
          const easedProgress = 1 - Math.pow(1 - progress, 3);

          setPrecisionView({
            scale:
              fromView.scale +
              (DEFAULT_PRECISION_VIEW.scale - fromView.scale) * easedProgress,
            x: fromView.x + (DEFAULT_PRECISION_VIEW.x - fromView.x) * easedProgress,
            y: fromView.y + (DEFAULT_PRECISION_VIEW.y - fromView.y) * easedProgress,
          });

          if (progress < 1) {
            precisionSettleAnimationRef.current = requestAnimationFrame(tick);
            return;
          }

          precisionSettleAnimationRef.current = null;
          setPrecisionView(DEFAULT_PRECISION_VIEW);
        };

        precisionSettleAnimationRef.current = requestAnimationFrame(tick);
      },
      [cancelPrecisionSettleAnimation],
    );

    useEffect(
      () => () => {
        cancelPrecisionSettleAnimation();
      },
      [cancelPrecisionSettleAnimation],
    );

    useEffect(() => {
      if (!cropRect) {
        previousCropDisplayMappingRef.current = null;
        return;
      }

      const nextMapping = { cropRect, imageStageSize };
      const previousMapping = previousCropDisplayMappingRef.current;
      previousCropDisplayMappingRef.current = nextMapping;

      if (
        !previousMapping ||
        previousMapping.cropRect.x === cropRect.x &&
        previousMapping.cropRect.y === cropRect.y &&
        previousMapping.cropRect.width === cropRect.width &&
        previousMapping.cropRect.height === cropRect.height &&
        previousMapping.imageStageSize.width === imageStageSize.width &&
        previousMapping.imageStageSize.height === imageStageSize.height
      ) {
        return;
      }

      const previousPixelsPerSource =
        previousMapping.imageStageSize.width / previousMapping.cropRect.width;
      const nextPixelsPerSource = imageStageSize.width / cropRect.width;
      const scale = nextPixelsPerSource / previousPixelsPerSource;

      setStamps((currentStamps) =>
        currentStamps.map((stamp) => ({
          ...stamp,
          scale: stamp.scale * scale,
          x:
            ((previousMapping.cropRect.x +
              (stamp.x / previousMapping.imageStageSize.width) *
                previousMapping.cropRect.width -
              cropRect.x) /
              cropRect.width) *
            imageStageSize.width,
          y:
            ((previousMapping.cropRect.y +
              (stamp.y / previousMapping.imageStageSize.height) *
                previousMapping.cropRect.height -
              cropRect.y) /
              cropRect.height) *
            imageStageSize.height,
        })),
      );
    }, [cropRect, imageStageSize]);

    const updateStamp = useCallback(
      (id: string, patch: Partial<Omit<EmojiStamp, "id" | "emoji">>) => {
        setStamps((currentStamps) =>
          currentStamps.map((stamp) =>
            stamp.id === id ? { ...stamp, ...patch } : stamp,
          ),
        );
      },
      [],
    );

    const addEmojiStamp = useCallback(
      (emoji: string) => {
        if (!image) {
          return;
        }

        const id =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
        const stampX = isPrecisionEditOpen
          ? clamp(
              (stageSize.width / 2 - contentOffset.x - precisionView.x) /
                editorViewScale,
              0,
              imageStageSize.width,
            )
          : imageStageSize.width / 2;
        const stampY = isPrecisionEditOpen
          ? clamp(
              (stageSize.height / 2 - contentOffset.y - precisionView.y) /
                editorViewScale,
              0,
              imageStageSize.height,
            )
          : imageStageSize.height / 2;

        setStamps((currentStamps) => [
          ...currentStamps,
          {
            id,
            emoji,
            x: stampX,
            y: stampY,
            scale: 1,
            rotation: 0,
          },
        ]);
        setSelectedStampId(id);
      },
      [
        contentOffset.x,
        contentOffset.y,
        editorViewScale,
        image,
        imageStageSize.height,
        imageStageSize.width,
        isPrecisionEditOpen,
        precisionView.x,
        precisionView.y,
        stageSize.height,
        stageSize.width,
      ],
    );

    const handleEmojiPicked = useCallback(
      (emoji: string) => {
        if (!image) {
          return;
        }

        addEmojiStamp(emoji);
        setRecentEmojis((currentRecentEmojis) => {
          const nextRecentEmojis = [
            emoji,
            ...currentRecentEmojis.filter(
              (recentEmoji) => recentEmoji !== emoji,
            ),
          ].slice(0, RECENT_EMOJI_LIMIT);

          saveRecentEmojis(nextRecentEmojis);
          return nextRecentEmojis;
        });
        setIsEmojiSheetOpen(false);
      },
      [addEmojiStamp, image],
    );

    const deleteSelectedStamp = useCallback(() => {
      if (!selectedStampId) {
        return;
      }

      setStamps((currentStamps) =>
        currentStamps.filter((stamp) => stamp.id !== selectedStampId),
      );
      setSelectedStampId(null);
    }, [selectedStampId]);

    const moveSelectedStampLayer = useCallback(
      (direction: "backward" | "forward") => {
        if (!selectedStampId) {
          return;
        }

        setStamps((currentStamps) => {
          const currentIndex = currentStamps.findIndex(
            (stamp) => stamp.id === selectedStampId,
          );

          if (currentIndex < 0) {
            return currentStamps;
          }

          const targetIndex =
            direction === "forward"
              ? Math.min(currentStamps.length - 1, currentIndex + 1)
              : Math.max(0, currentIndex - 1);

          if (targetIndex === currentIndex) {
            return currentStamps;
          }

          const nextStamps = [...currentStamps];
          const [selectedStamp] = nextStamps.splice(currentIndex, 1);
          nextStamps.splice(targetIndex, 0, selectedStamp);
          return nextStamps;
        });
      },
      [selectedStampId],
    );

    const openPrecisionEdit = useCallback(() => {
      cancelPrecisionSettleAnimation();
      setPrecisionView(DEFAULT_PRECISION_VIEW);
      setIsPrecisionEditOpen(true);
    }, [cancelPrecisionSettleAnimation]);

    const closePrecisionEdit = useCallback(() => {
      cancelPrecisionSettleAnimation();
      setIsPrecisionEditOpen(false);
      setPrecisionView(DEFAULT_PRECISION_VIEW);
      setSelectedStampId(null);
    }, [cancelPrecisionSettleAnimation]);

    const startBackgroundStampDrag = useCallback(
      (target: Konva.Node, point: TouchPoint | null) => {
        if (
          !isPrecisionEditOpen ||
          !selectedStampId ||
          !point ||
          !isBackgroundTarget(target)
        ) {
          return;
        }

        const selectedStamp = stamps.find(
          (stamp) => stamp.id === selectedStampId,
        );

        if (!selectedStamp) {
          return;
        }

        backgroundStampDragRef.current = {
          hasMoved: false,
          stampId: selectedStamp.id,
          startPoint: point,
          startX: selectedStamp.x,
          startY: selectedStamp.y,
        };
      },
      [isPrecisionEditOpen, selectedStampId, stamps],
    );

    const moveBackgroundStampDrag = useCallback(
      (point: TouchPoint | null) => {
        const gesture = backgroundStampDragRef.current;

        if (!gesture || !point) {
          return;
        }

        const deltaX = point.x - gesture.startPoint.x;
        const deltaY = point.y - gesture.startPoint.y;

        if (!gesture.hasMoved && Math.hypot(deltaX, deltaY) < 4) {
          return;
        }

        gesture.hasMoved = true;
        ignoreNextTapRef.current = true;

        updateStamp(gesture.stampId, {
          x: gesture.startX + deltaX / editorViewScale,
          y: gesture.startY + deltaY / editorViewScale,
        });
      },
      [editorViewScale, updateStamp],
    );

    const endBackgroundStampDrag = useCallback(() => {
      backgroundStampDragRef.current = null;
    }, []);

    const handleStageTouchStart = useCallback(
      (event: Konva.KonvaEventObject<TouchEvent>) => {
        if (event.evt.touches.length < 2) {
          touchGestureRef.current = null;
          const stage = event.target.getStage();
          startBackgroundStampDrag(
            event.target,
            stage && event.evt.touches.length === 1
              ? getStageTouchPoint(stage, event.evt.touches[0])
              : null,
          );
          return;
        }

        const targetStampId = getStampIdFromTarget(event.target);
        const activeStampId = targetStampId ?? selectedStampId;
        const touchGeometry = getTouchGeometry(event);

        if (!activeStampId) {
          if (isPrecisionEditOpen && touchGeometry) {
            event.evt.preventDefault();
            cancelPrecisionSettleAnimation();
            ignoreNextTapRef.current = true;
            baseTouchGestureRef.current = {
              focalX:
                (touchGeometry.center.x -
                  contentOffset.x -
                  precisionView.x) /
                editorViewScale,
              focalY:
                (touchGeometry.center.y -
                  contentOffset.y -
                  precisionView.y) /
                editorViewScale,
              startCenter: touchGeometry.center,
              startDistance: touchGeometry.distance,
              startScale: precisionView.scale,
            };
          }

          return;
        }

        if (targetStampId) {
          setSelectedStampId(targetStampId);
        }

        const selectedStamp = stamps.find(
          (stamp) => stamp.id === activeStampId,
        );
        if (!selectedStamp || !touchGeometry) {
          return;
        }

        event.evt.preventDefault();
        event.target.stopDrag();
        ignoreNextTapRef.current = true;
        touchGestureRef.current = {
          stampId: activeStampId,
          startAngle: touchGeometry.angle,
          startCenter: touchGeometry.center,
          startDistance: touchGeometry.distance,
          startRotation: selectedStamp.rotation,
          startScale: selectedStamp.scale,
          startX: selectedStamp.x,
          startY: selectedStamp.y,
        };
      },
      [
        cancelPrecisionSettleAnimation,
        contentOffset.x,
        contentOffset.y,
        editorViewScale,
        isPrecisionEditOpen,
        precisionView.scale,
        precisionView.x,
        precisionView.y,
        selectedStampId,
        startBackgroundStampDrag,
        stamps,
      ],
    );

    const handleStageTouchMove = useCallback(
      (event: Konva.KonvaEventObject<TouchEvent>) => {
        const gesture = touchGestureRef.current;
        const baseGesture = baseTouchGestureRef.current;

        if (event.evt.touches.length === 1) {
          const stage = event.target.getStage();
          moveBackgroundStampDrag(
            stage ? getStageTouchPoint(stage, event.evt.touches[0]) : null,
          );

          if (backgroundStampDragRef.current?.hasMoved) {
            event.evt.preventDefault();
          }

          return;
        }

        if ((!gesture && !baseGesture) || event.evt.touches.length < 2) {
          return;
        }

        const touchGeometry = getTouchGeometry(event);

        if (!touchGeometry) {
          return;
        }

        event.evt.preventDefault();

        if (baseGesture) {
          const rawScale =
            baseGesture.startScale *
            (touchGeometry.distance / baseGesture.startDistance);
          const nextScale = getRubberBandPrecisionScale(rawScale);
          const nextEditorViewScale = precisionBaseScale * nextScale;

          setPrecisionView({
            scale: nextScale,
            x:
              touchGeometry.center.x -
              contentOffset.x -
              baseGesture.focalX * nextEditorViewScale,
            y:
              touchGeometry.center.y -
              contentOffset.y -
              baseGesture.focalY * nextEditorViewScale,
          });
          return;
        }

        if (!gesture) {
          return;
        }

        updateStamp(gesture.stampId, {
          rotation:
            gesture.startRotation + touchGeometry.angle - gesture.startAngle,
          scale: Math.max(
            0.35,
            gesture.startScale *
              (touchGeometry.distance / gesture.startDistance),
          ),
          x:
            gesture.startX +
            (touchGeometry.center.x - gesture.startCenter.x) / editorViewScale,
          y:
            gesture.startY +
            (touchGeometry.center.y - gesture.startCenter.y) / editorViewScale,
        });
      },
      [
        contentOffset.x,
        contentOffset.y,
        editorViewScale,
        moveBackgroundStampDrag,
        precisionBaseScale,
        updateStamp,
      ],
    );

    const handleStageTouchEnd = useCallback(
      (event: Konva.KonvaEventObject<TouchEvent>) => {
        if (event.evt.touches.length < 2) {
          const shouldSettleBaseView =
            baseTouchGestureRef.current !== null &&
            precisionView.scale <= MIN_PRECISION_SCALE;

          touchGestureRef.current = null;
          baseTouchGestureRef.current = null;
          endBackgroundStampDrag();

          if (shouldSettleBaseView) {
            settlePrecisionView(precisionView);
          }
        }
      },
      [endBackgroundStampDrag, precisionView, settlePrecisionView],
    );

    const handleEmojiDesignSelected = useCallback((designId: EmojiDesignId) => {
      setEmojiDesignId(designId);
      saveEmojiDesignId(designId);
    }, []);

    const handleImageAdjustmentChange = useCallback(
      (adjustmentId: keyof ImageAdjustments, value: number) => {
        setDraftImageAdjustments((currentAdjustments) => ({
          ...currentAdjustments,
          [adjustmentId]: value,
        }));
      },
      [],
    );

    const applyImageAdjustmentChange = useCallback(
      (adjustmentId: keyof ImageAdjustments, value: number) => {
        setDraftImageAdjustments((currentAdjustments) => ({
          ...currentAdjustments,
          [adjustmentId]: value,
        }));
        setImageAdjustments((currentAdjustments) => ({
          ...currentAdjustments,
          [adjustmentId]: value,
        }));
      },
      [],
    );

    const resetImageAdjustments = useCallback(() => {
      setImageAdjustments(DEFAULT_IMAGE_ADJUSTMENTS);
      setDraftImageAdjustments(DEFAULT_IMAGE_ADJUSTMENTS);
    }, []);

    const handleCropAspectChange = useCallback((aspectId: CropAspectId) => {
      setCropSettings({
        aspectId,
        offsetX: 0,
        offsetY: 0,
        zoom: 0,
      });
    }, []);

    const handleCropOffsetChange = useCallback(
      (axis: "offsetX" | "offsetY" | "zoom", value: number) => {
        setCropSettings((currentSettings) => ({
          ...currentSettings,
          [axis]: value,
        }));
      },
      [],
    );

    const resetCropSettings = useCallback(() => {
      setCropSettings(DEFAULT_CROP_SETTINGS);
    }, []);

    const editorStage =
      photoUrl && image ? (
        <Stage
          ref={stageRef}
          aria-label={photoName ?? "選んだ写真"}
          className="konva-stage"
          width={stageSize.width}
          height={stageSize.height}
          onMouseDown={(event) => {
            startBackgroundStampDrag(
              event.target,
              getStagePointerPoint(event.target.getStage()),
            );
          }}
          onMouseMove={(event) => {
            moveBackgroundStampDrag(
              getStagePointerPoint(event.target.getStage()),
            );
          }}
          onMouseUp={endBackgroundStampDrag}
          onMouseLeave={endBackgroundStampDrag}
          onClick={(event) => {
            if (ignoreNextTapRef.current) {
              ignoreNextTapRef.current = false;
              return;
            }

            if (isBackgroundTarget(event.target)) {
              setSelectedStampId(null);
            }
          }}
          onTap={(event) => {
            if (ignoreNextTapRef.current) {
              ignoreNextTapRef.current = false;
              return;
            }

            if (isBackgroundTarget(event.target)) {
              setSelectedStampId(null);
            }
          }}
          onTouchStart={(event) => {
            handleStageTouchStart(event);
          }}
          onTouchMove={handleStageTouchMove}
          onTouchEnd={handleStageTouchEnd}
          onTouchCancel={handleStageTouchEnd}
        >
          <Layer
            scaleX={editorViewScale}
            scaleY={editorViewScale}
            x={
              isPrecisionEditOpen
                ? contentOffset.x + precisionView.x
                : contentOffset.x
            }
            y={
              isPrecisionEditOpen
                ? contentOffset.y + precisionView.y
                : contentOffset.y
            }
          >
            <KonvaImage
              image={adjustedImage ?? image}
              crop={cropRect ?? undefined}
              preventDefault={false}
              width={imageStageSize.width}
              height={imageStageSize.height}
            />
            {stamps.map((stamp) => (
              <EmojiStampNode
                emojiDesignId={emojiDesignId}
                isEditable={isPrecisionEditOpen}
                isSelected={isPrecisionEditOpen && stamp.id === selectedStampId}
                key={stamp.id}
                stamp={stamp}
                onChange={updateStamp}
                onSelect={setSelectedStampId}
              />
            ))}
          </Layer>
        </Stage>
      ) : null;

    useImperativeHandle(
      ref,
      () => ({
        exportPngBlob: async (quality) => {
          if (!stageRef.current || !image) {
            throw new Error("保存できる画像がありません。");
          }

          setSelectedStampId(null);
          await waitForNextPaint();

          return stageToPngBlob(stageRef.current, {
            pixelRatio: getExportPixelRatio(
              cropRect ?? getCropRect(image, cropSettings),
              stageSize,
              quality,
            ),
          });
        },
      }),
      [cropRect, cropSettings, image, stageSize],
    );

    return (
      <section className="panel editor-panel" aria-labelledby="editor-title">
        <div className="editor-heading">
          <div>
            <p className="step-label">STEP 2</p>
            <h2 id="editor-title">写真に絵文字スタンプを追加</h2>
            <p>絵文字スタンプの追加や位置調整は、編集画面で行えます。</p>
          </div>
        </div>


        {image && !isPrecisionEditOpen ? (
          <p className="output-preview-label">プレビュー</p>
        ) : null}
        <div className="canvas-frame" ref={frameRef}>
          {photoUrl && image ? (
            isPrecisionEditOpen ? (
              <div className="canvas-frame-editing">細かく編集中</div>
            ) : (
              editorStage
            )
          ) : (
            <CanvasStatus isError={hasError} isLoading={isLoading} />
          )}
        </div>

        {image ? (
          <button
            className="precision-edit-button"
            type="button"
            onClick={openPrecisionEdit}
          >
            絵文字スタンプを編集する
          </button>
        ) : null}

        {isPrecisionEditOpen ? (
          <div className="precision-edit-modal" role="dialog" aria-modal="true">
            <div className="precision-edit-header">
              <div className="precision-edit-heading-copy">
                <h2>絵文字スタンプを編集</h2>
                <p>
                  2本指で写真を拡大・移動。絵文字スタンプを選ぶと位置調整できます。
                </p>
              </div>
              <button
                className="precision-edit-close-button"
                type="button"
                onClick={closePrecisionEdit}
              >
                完了
              </button>
            </div>
            <div className="precision-edit-canvas" ref={precisionCanvasRef}>
              {editorStage}
            </div>
            <div className="precision-edit-footer">
              <button
                className="precision-add-emoji-button"
                disabled={!image}
                type="button"
                onClick={() => setIsEmojiSheetOpen(true)}
              >
                <SmilePlus aria-hidden="true" size={18} />
                絵文字スタンプを追加
              </button>
              {selectedStampId ? (
                <div className="selected-stamp-toolbar" aria-label="選択中スタンプ操作">
                  <button
                    className="layer-order-button"
                    type="button"
                    onClick={() => moveSelectedStampLayer("backward")}
                  >
                    <ArrowDown aria-hidden="true" size={18} />
                    背面へ
                  </button>
                  <button
                    className="layer-order-button"
                    type="button"
                    onClick={() => moveSelectedStampLayer("forward")}
                  >
                    <ArrowUp aria-hidden="true" size={18} />
                    前面へ
                  </button>
                  <button
                    className="delete-stamp-button"
                    type="button"
                    onClick={deleteSelectedStamp}
                  >
                    <Trash2 aria-hidden="true" size={18} />
                    削除
                  </button>
                </div>
              ) : (
                <p className="precision-edit-hint">
                  背景ドラッグで選択中の絵文字スタンプを移動
                </p>
              )}
            </div>
          </div>
        ) : null}

        {image ? (
          <ImageAdjustmentControls
            adjustments={draftImageAdjustments}
            cropSettings={cropSettings}
            openPanel={openImageAdjustmentPanel}
            onApplyChange={applyImageAdjustmentChange}
            onChange={handleImageAdjustmentChange}
            onCropAspectChange={handleCropAspectChange}
            onCropOffsetChange={handleCropOffsetChange}
            onOpenPanelChange={setOpenImageAdjustmentPanel}
            onResetCrop={resetCropSettings}
            onReset={resetImageAdjustments}
          />
        ) : null}

        {isEmojiSheetOpen ? (
          <EmojiStampSheet
            activeCategoryId={activeCategoryId}
            recentEmojis={recentEmojis}
            selectedDesignId={emojiDesignId}
            onAddStamp={handleEmojiPicked}
            onClose={() => setIsEmojiSheetOpen(false)}
            onSelectDesign={handleEmojiDesignSelected}
            onSelectCategory={setActiveCategoryId}
          />
        ) : null}
      </section>
    );
  },
);

type ImageAdjustmentControlsProps = {
  adjustments: ImageAdjustments;
  cropSettings: CropSettings;
  openPanel: ImageAdjustmentPanelId;
  onApplyChange: (adjustmentId: keyof ImageAdjustments, value: number) => void;
  onChange: (adjustmentId: keyof ImageAdjustments, value: number) => void;
  onCropAspectChange: (aspectId: CropAspectId) => void;
  onCropOffsetChange: (
    axis: "offsetX" | "offsetY" | "zoom",
    value: number,
  ) => void;
  onOpenPanelChange: (panelId: ImageAdjustmentPanelId) => void;
  onReset: () => void;
  onResetCrop: () => void;
};

function ImageAdjustmentControls({
  adjustments,
  cropSettings,
  openPanel,
  onApplyChange,
  onChange,
  onCropAspectChange,
  onCropOffsetChange,
  onOpenPanelChange,
  onReset,
  onResetCrop,
}: ImageAdjustmentControlsProps) {
  const hasAdjustment = IMAGE_ADJUSTMENT_CONTROLS.some(
    (control) => adjustments[control.id] !== 0,
  );
  const hasCropAdjustment =
    cropSettings.aspectId !== "original" ||
    cropSettings.offsetX !== 0 ||
    cropSettings.offsetY !== 0 ||
    cropSettings.zoom !== 0;
  const canMoveCrop = cropSettings.aspectId !== "original" || cropSettings.zoom > 0;

  const handleSummaryClick =
    (panelId: Exclude<ImageAdjustmentPanelId, null>) =>
    (event: ReactMouseEvent<HTMLElement>) => {
      event.preventDefault();
      onOpenPanelChange(openPanel === panelId ? null : panelId);
    };

  return (
    <>
    <details
      className="image-adjustment-panel"
      open={openPanel === "crop"}
    >
      <summary
        className="image-adjustment-summary-row"
        onClick={handleSummaryClick("crop")}
      >
        <span className="image-adjustment-summary-icon" aria-hidden="true">
          <SlidersHorizontal size={18} />
        </span>
        <div className="image-adjustment-summary-copy">
          <p className="image-adjustment-title">切り抜き</p>
        </div>
        <ChevronDown
          aria-hidden="true"
          className="image-adjustment-chevron"
          size={18}
        />
      </summary>
      <div className="image-adjustment-body">
        <div className="crop-controls">
          <label className="crop-control">
            <span className="image-adjustment-label">
              <span>アスペクト比</span>
            </span>
            <select
              className="crop-aspect-select"
              value={cropSettings.aspectId}
              onChange={(event) =>
                onCropAspectChange(event.currentTarget.value as CropAspectId)
              }
            >
              {CROP_ASPECT_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="image-adjustment-control">
            <span className="image-adjustment-label">
              <span>拡大</span>
              <output>{formatAdjustmentValue(cropSettings.zoom)}</output>
            </span>
            <input
              max={50}
              min={0}
              step={1}
              type="range"
              value={cropSettings.zoom}
              onChange={(event) =>
                onCropOffsetChange("zoom", Number(event.currentTarget.value))
              }
            />
          </label>
          <label className="image-adjustment-control">
            <span className="image-adjustment-label">
              <span>左右位置</span>
              <output>{formatAdjustmentValue(cropSettings.offsetX)}</output>
            </span>
            <input
              disabled={!canMoveCrop}
              max={50}
              min={-50}
              step={1}
              type="range"
              value={cropSettings.offsetX}
              onChange={(event) =>
                onCropOffsetChange("offsetX", Number(event.currentTarget.value))
              }
            />
          </label>
          <label className="image-adjustment-control">
            <span className="image-adjustment-label">
              <span>上下位置</span>
              <output>{formatAdjustmentValue(cropSettings.offsetY)}</output>
            </span>
            <input
              disabled={!canMoveCrop}
              max={50}
              min={-50}
              step={1}
              type="range"
              value={cropSettings.offsetY}
              onChange={(event) =>
                onCropOffsetChange("offsetY", Number(event.currentTarget.value))
              }
            />
          </label>
          <div className="image-adjustment-actions">
            <button
              className="image-adjustment-reset"
              disabled={!hasCropAdjustment}
              type="button"
              onClick={onResetCrop}
            >
              切り抜きをリセット
            </button>
          </div>
        </div>
      </div>
    </details>

    <details
      className="image-adjustment-panel"
      open={openPanel === "tone"}
    >
      <summary
        className="image-adjustment-summary-row"
        onClick={handleSummaryClick("tone")}
      >
        <span className="image-adjustment-summary-icon" aria-hidden="true">
          <SlidersHorizontal size={18} />
        </span>
        <div className="image-adjustment-summary-copy">
          <p className="image-adjustment-title">明るさ・色</p>
        </div>
        <ChevronDown
          aria-hidden="true"
          className="image-adjustment-chevron"
          size={18}
        />
      </summary>
      <div className="image-adjustment-body">
        <div className="image-adjustment-controls">
          {IMAGE_ADJUSTMENT_CONTROLS.map((control) => (
            <label className="image-adjustment-control" key={control.id}>
              <span className="image-adjustment-label">
                <span>{control.label}</span>
                <output>{formatAdjustmentValue(adjustments[control.id])}</output>
              </span>
              <input
                max={50}
                min={-50}
                step={1}
                type="range"
                value={adjustments[control.id]}
                onChange={(event) =>
                  onChange(control.id, Number(event.currentTarget.value))
                }
                onMouseUp={(event) =>
                  onApplyChange(control.id, Number(event.currentTarget.value))
                }
                onTouchEnd={(event) =>
                  onApplyChange(control.id, Number(event.currentTarget.value))
                }
                onKeyUp={(event) =>
                  onApplyChange(control.id, Number(event.currentTarget.value))
                }
              />
            </label>
          ))}
          <div className="image-adjustment-actions">
            <button
              className="image-adjustment-reset"
              disabled={!hasAdjustment}
              type="button"
              onClick={onReset}
            >
              色調整をリセット
            </button>
          </div>
        </div>
      </div>
    </details>
    </>
  );
}

type EmojiStampNodeProps = {
  emojiDesignId: EmojiDesignId;
  isEditable: boolean;
  isSelected: boolean;
  stamp: EmojiStamp;
  onChange: (
    id: string,
    patch: Partial<Omit<EmojiStamp, "id" | "emoji">>,
  ) => void;
  onSelect: (id: string) => void;
};

function EmojiStampNode({
  emojiDesignId,
  isEditable,
  isSelected,
  stamp,
  onChange,
  onSelect,
}: EmojiStampNodeProps) {
  const textRef = useRef<Konva.Text | null>(null);
  const imageRef = useRef<Konva.Image | null>(null);
  const transformerRef = useRef<Konva.Transformer | null>(null);
  const twemojiImage = useTwemojiImage(stamp.emoji, emojiDesignId);
  const transformerAnchorSize = clamp(stamp.scale * 16, 9, 18);
  const transformerRotateOffset = clamp(stamp.scale * 38, 22, 44);

  useEffect(() => {
    const selectedNode =
      emojiDesignId === "twemoji" && twemojiImage ? imageRef.current : textRef.current;

    if (!isSelected || !selectedNode || !transformerRef.current) {
      return;
    }

    transformerRef.current.nodes([selectedNode]);
    transformerRef.current.getLayer()?.batchDraw();
  }, [emojiDesignId, isSelected, twemojiImage]);

  const handleSelect = () => {
    if (!isEditable) {
      return;
    }

    onSelect(stamp.id);
  };

  const handleDragEnd = (event: Konva.KonvaEventObject<DragEvent>) => {
    onChange(stamp.id, {
      x: event.target.x(),
      y: event.target.y(),
    });
  };

  const handleTransformEnd = () => {
    const node =
      emojiDesignId === "twemoji" && twemojiImage ? imageRef.current : textRef.current;

    if (!node) {
      return;
    }

    onChange(stamp.id, {
      x: node.x(),
      y: node.y(),
      scale: Math.max(0.35, node.scaleX()),
      rotation: node.rotation(),
    });
  };

  return (
    <>
      {emojiDesignId === "twemoji" && twemojiImage ? (
        <KonvaImage
          ref={imageRef}
          draggable={isEditable}
          id={getStampNodeId(stamp.id)}
          image={twemojiImage}
          width={INITIAL_STAMP_SIZE}
          height={INITIAL_STAMP_SIZE}
          offsetX={INITIAL_STAMP_SIZE / 2}
          offsetY={INITIAL_STAMP_SIZE / 2}
          rotation={stamp.rotation}
          scaleX={stamp.scale}
          scaleY={stamp.scale}
          x={stamp.x}
          y={stamp.y}
          onClick={handleSelect}
          onDragEnd={handleDragEnd}
          onTap={handleSelect}
          onTouchStart={handleSelect}
          onTransformEnd={handleTransformEnd}
        />
      ) : (
        <Text
          ref={textRef}
          draggable={isEditable}
          id={getStampNodeId(stamp.id)}
          fontSize={INITIAL_STAMP_SIZE}
          offsetX={INITIAL_STAMP_SIZE / 2}
          offsetY={INITIAL_STAMP_SIZE / 2}
          rotation={stamp.rotation}
          scaleX={stamp.scale}
          scaleY={stamp.scale}
          text={stamp.emoji}
          x={stamp.x}
          y={stamp.y}
          onClick={handleSelect}
          onDragEnd={handleDragEnd}
          onTap={handleSelect}
          onTouchStart={handleSelect}
          onTransformEnd={handleTransformEnd}
        />
      )}
      {isSelected ? (
        <Transformer
          ref={transformerRef}
          anchorCornerRadius={8}
          anchorFill="#ffffff"
          anchorSize={transformerAnchorSize}
          borderDash={[6, 4]}
          borderStroke="#2f7d5f"
          enabledAnchors={["top-left", "top-right", "bottom-left", "bottom-right"]}
          flipEnabled={false}
          keepRatio
          rotateAnchorOffset={transformerRotateOffset}
          rotateEnabled
          boundBoxFunc={(oldBox, newBox) => {
            if (
              newBox.width < MIN_STAMP_SIZE ||
              newBox.height < MIN_STAMP_SIZE
            ) {
              return oldBox;
            }

            return newBox;
          }}
        />
      ) : null}
    </>
  );
}

type EmojiDesignSettingsProps = {
  selectedDesignId: EmojiDesignId;
  onSelectDesign: (designId: EmojiDesignId) => void;
};

function EmojiDesignSettings({
  selectedDesignId,
  onSelectDesign,
}: EmojiDesignSettingsProps) {
  return (
    <div className="emoji-design-settings" aria-label="絵文字スタンプの見た目">
      <p className="emoji-design-title">絵文字スタンプの見た目</p>
      <div className="emoji-design-options">
        {EMOJI_DESIGNS.map((design) => (
          <button
            className={
              design.id === selectedDesignId
                ? "emoji-design-option emoji-design-option-active"
                : "emoji-design-option"
            }
            key={design.id}
            type="button"
            onClick={() => onSelectDesign(design.id)}
          >
            <span className="emoji-design-sample" aria-hidden="true">
              {design.id === "twemoji" ? (
                <img alt="" src={getTwemojiUrl(design.sampleEmoji)} />
              ) : (
                design.sampleEmoji
              )}
            </span>
            <span className="emoji-design-copy">
              <span>{design.label}</span>
              <small>{design.description}</small>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}


type EmojiStampSheetProps = {
  activeCategoryId: EmojiCategoryId;
  recentEmojis: string[];
  selectedDesignId: EmojiDesignId;
  onAddStamp: (emoji: string) => void;
  onClose: () => void;
  onSelectDesign: (designId: EmojiDesignId) => void;
  onSelectCategory: (categoryId: EmojiCategoryId) => void;
};

function EmojiStampSheet({
  activeCategoryId,
  recentEmojis,
  selectedDesignId,
  onAddStamp,
  onClose,
  onSelectDesign,
  onSelectCategory,
}: EmojiStampSheetProps) {
  const activeCategory =
    EMOJI_CATEGORIES.find((category) => category.id === activeCategoryId) ??
    EMOJI_CATEGORIES[0];
  const shouldShowRecentEmojis = activeCategory.id === "おすすめ";
  const shouldShowAllEmojiSections = activeCategory.id === "すべて";
  const categoryEmojis = shouldShowRecentEmojis
    ? activeCategory.emojis.filter((emoji) => !recentEmojis.includes(emoji))
    : activeCategory.emojis;
  const visibleEmojis = shouldShowRecentEmojis
    ? [...recentEmojis, ...categoryEmojis]
    : categoryEmojis;

  return (
    <div className="emoji-sheet-backdrop" role="presentation" onClick={onClose}>
      <div
        className="emoji-sheet"
        role="dialog"
        aria-label="絵文字スタンプを選ぶ"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="emoji-sheet-header">
          <div>
            <h2>絵文字スタンプを選ぶ</h2>
            <p>タップすると写真に追加されます。</p>
          </div>
          <button className="emoji-sheet-close-button" type="button" onClick={onClose}>
            <X aria-hidden="true" size={20} />
          </button>
        </div>
        <EmojiDesignSettings
          selectedDesignId={selectedDesignId}
          onSelectDesign={onSelectDesign}
        />
        <div className="emoji-category-tabs" aria-label="絵文字スタンプカテゴリ">
          {EMOJI_CATEGORIES.map((category) => (
            <button
              className={
                category.id === activeCategoryId
                  ? "emoji-category-tab emoji-category-tab-active"
                  : "emoji-category-tab"
              }
              key={category.id}
              type="button"
              onClick={() => onSelectCategory(category.id)}
            >
              {category.id}
            </button>
          ))}
        </div>
        <div className="emoji-grid" aria-label={`${activeCategory.id}の絵文字スタンプ`}>
          {shouldShowAllEmojiSections
            ? ALL_EMOJI_SECTIONS.map((section) => (
                <div className="emoji-section" key={section.id}>
                  <h3 className="emoji-section-title">{section.id}</h3>
                  <div className="emoji-section-grid">
                    {section.emojis.map((emoji) => (
                      <button
                        className="emoji-grid-button"
                        key={`${section.id}-${emoji}`}
                        type="button"
                        onClick={() => onAddStamp(emoji)}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            : visibleEmojis.map((emoji) => (
                <button
                  className="emoji-grid-button"
                  key={`${activeCategory.id}-${emoji}`}
                  type="button"
                  onClick={() => onAddStamp(emoji)}
                >
                  {emoji}
                </button>
              ))}
        </div>
      </div>
    </div>
  );
}


type CanvasStatusProps = {
  isError: boolean;
  isLoading: boolean;
};

function CanvasStatus({ isError, isLoading }: CanvasStatusProps) {
  if (isLoading) {
    return <div className="editor-status">写真を読み込んでいます...</div>;
  }

  if (isError) {
    return (
      <div className="editor-status editor-status-error">
        この写真を読み込めませんでした。
      </div>
    );
  }

  return (
    <div className="editor-placeholder" aria-label="編集エリア">
      <SmilePlus aria-hidden="true" size={36} />
    </div>
  );
}

function waitForNextPaint() {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

function getExportPixelRatio(
  cropRect: CropRect,
  stageSize: CanvasSize,
  quality: ExportQualityOption,
) {
  const originalPixelRatio = Math.max(
    1,
    cropRect.width / stageSize.width,
    cropRect.height / stageSize.height,
  );

  if (!quality.maxLongSide) {
    return originalPixelRatio;
  }

  const stageLongSide = Math.max(stageSize.width, stageSize.height);
  const cappedPixelRatio = quality.maxLongSide / stageLongSide;

  return Math.max(1, Math.min(originalPixelRatio, cappedPixelRatio));
}

function getCropRect(
  image: HTMLImageElement,
  cropSettings: CropSettings,
): CropRect {
  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  const targetRatio =
    CROP_ASPECT_OPTIONS.find((option) => option.id === cropSettings.aspectId)
      ?.ratio ?? null;

  if (!targetRatio) {
    const zoomScale = 1 + cropSettings.zoom / 100;
    const width = imageWidth / zoomScale;
    const height = imageHeight / zoomScale;
    const maxX = imageWidth - width;
    const maxY = imageHeight - height;
    const x = (maxX / 2) * (1 + cropSettings.offsetX / 50);
    const y = (maxY / 2) * (1 + cropSettings.offsetY / 50);

    return {
      x: clamp(x, 0, maxX),
      y: clamp(y, 0, maxY),
      width,
      height,
    };
  }

  const imageRatio = imageWidth / imageHeight;
  let width = imageWidth;
  let height = imageHeight;

  if (imageRatio > targetRatio) {
    width = imageHeight * targetRatio;
  } else {
    height = imageWidth / targetRatio;
  }

  const zoomScale = 1 + cropSettings.zoom / 100;
  width /= zoomScale;
  height /= zoomScale;

  const maxX = imageWidth - width;
  const maxY = imageHeight - height;
  const x = (maxX / 2) * (1 + cropSettings.offsetX / 50);
  const y = (maxY / 2) * (1 + cropSettings.offsetY / 50);

  return {
    x: clamp(x, 0, maxX),
    y: clamp(y, 0, maxY),
    width,
    height,
  };
}

function getTouchGeometry(event: Konva.KonvaEventObject<TouchEvent>) {
  const stage = event.target.getStage();

  if (!stage || event.evt.touches.length < 2) {
    return null;
  }

  const firstTouch = getStageTouchPoint(stage, event.evt.touches[0]);
  const secondTouch = getStageTouchPoint(stage, event.evt.touches[1]);
  const deltaX = secondTouch.x - firstTouch.x;
  const deltaY = secondTouch.y - firstTouch.y;

  return {
    angle: radiansToDegrees(Math.atan2(deltaY, deltaX)),
    center: {
      x: (firstTouch.x + secondTouch.x) / 2,
      y: (firstTouch.y + secondTouch.y) / 2,
    },
    distance: Math.hypot(deltaX, deltaY),
  };
}

function getStageTouchPoint(stage: Konva.Stage, touch: Touch): TouchPoint {
  const stageRect = stage.container().getBoundingClientRect();
  const scaleX = stage.width() / stageRect.width;
  const scaleY = stage.height() / stageRect.height;

  return {
    x: (touch.clientX - stageRect.left) * scaleX,
    y: (touch.clientY - stageRect.top) * scaleY,
  };
}

function getStagePointerPoint(stage: Konva.Stage | null): TouchPoint | null {
  if (!stage) {
    return null;
  }

  return stage.getPointerPosition();
}

function isBackgroundTarget(target: Konva.Node) {
  return !getStampIdFromTarget(target);
}

function radiansToDegrees(radians: number) {
  return (radians * 180) / Math.PI;
}

function applyImageAdjustments(
  image: HTMLImageElement,
  adjustments: ImageAdjustments,
) {
  if (isDefaultImageAdjustment(adjustments)) {
    return image;
  }

  const canvas = document.createElement("canvas");
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });

  canvas.width = width;
  canvas.height = height;

  if (!context) {
    return image;
  }

  context.drawImage(image, 0, 0, width, height);

  const imageData = context.getImageData(0, 0, width, height);
  const data = imageData.data;
  const brightness = adjustments.brightness / 100;
  const contrast = 1 + adjustments.contrast / 100;
  const saturation = 1 + adjustments.saturation / 100;
  const highlights = adjustments.highlights / 100;
  const shadows = adjustments.shadows / 100;

  for (let index = 0; index < data.length; index += 4) {
    let red = data[index] / 255;
    let green = data[index + 1] / 255;
    let blue = data[index + 2] / 255;

    red = (red - 0.5) * contrast + 0.5 + brightness;
    green = (green - 0.5) * contrast + 0.5 + brightness;
    blue = (blue - 0.5) * contrast + 0.5 + brightness;

    const luminance = red * 0.2126 + green * 0.7152 + blue * 0.0722;
    const highlightWeight = smoothStep(0.45, 1, luminance);
    const shadowWeight = 1 - smoothStep(0, 0.55, luminance);
    const toneLift = highlights * highlightWeight + shadows * shadowWeight;

    red += toneLift;
    green += toneLift;
    blue += toneLift;

    const adjustedLuminance = red * 0.2126 + green * 0.7152 + blue * 0.0722;
    red = adjustedLuminance + (red - adjustedLuminance) * saturation;
    green = adjustedLuminance + (green - adjustedLuminance) * saturation;
    blue = adjustedLuminance + (blue - adjustedLuminance) * saturation;

    data[index] = Math.round(clamp01(red) * 255);
    data[index + 1] = Math.round(clamp01(green) * 255);
    data[index + 2] = Math.round(clamp01(blue) * 255);
  }

  context.putImageData(imageData, 0, 0);
  return canvas;
}

function formatAdjustmentValue(value: number) {
  if (value > 0) {
    return `+${value}`;
  }

  return String(value);
}

function isDefaultImageAdjustment(adjustments: ImageAdjustments) {
  return IMAGE_ADJUSTMENT_CONTROLS.every(
    (control) => adjustments[control.id] === 0,
  );
}

function smoothStep(edge0: number, edge1: number, value: number) {
  const x = clamp01((value - edge0) / (edge1 - edge0));
  return x * x * (3 - 2 * x);
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function getRubberBandPrecisionScale(rawScale: number) {
  if (rawScale >= MIN_PRECISION_SCALE) {
    return clamp(rawScale, MIN_PRECISION_SCALE, MAX_PRECISION_SCALE);
  }

  const underScale = MIN_PRECISION_SCALE - rawScale;
  return clamp(
    MIN_PRECISION_SCALE - underScale * 0.36,
    MIN_RUBBER_BAND_SCALE,
    MIN_PRECISION_SCALE,
  );
}

function getStampNodeId(stampId: string) {
  return `${STAMP_NODE_ID_PREFIX}${stampId}`;
}

function getStampIdFromTarget(target: Konva.Node) {
  const nodeId = target.id();

  if (!nodeId.startsWith(STAMP_NODE_ID_PREFIX)) {
    return null;
  }

  return nodeId.slice(STAMP_NODE_ID_PREFIX.length);
}

function loadRecentEmojis() {
  try {
    const rawRecentEmojis = localStorage.getItem(RECENT_EMOJI_KEY);

    if (!rawRecentEmojis) {
      return [];
    }

    const parsedRecentEmojis = JSON.parse(rawRecentEmojis);

    if (!Array.isArray(parsedRecentEmojis)) {
      return [];
    }

    return parsedRecentEmojis
      .filter((emoji): emoji is string => typeof emoji === "string")
      .slice(0, RECENT_EMOJI_LIMIT);
  } catch {
    return [];
  }
}

function saveRecentEmojis(recentEmojis: string[]) {
  try {
    localStorage.setItem(RECENT_EMOJI_KEY, JSON.stringify(recentEmojis));
  } catch {
    // Recent emojis are a convenience only; storage failures should not block editing.
  }
}

function useTwemojiImage(emoji: string, emojiDesignId: EmojiDesignId) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    if (emojiDesignId !== "twemoji") {
      setImage(null);
      return;
    }

    let isActive = true;
    const nextImage = new window.Image();

    nextImage.crossOrigin = "anonymous";
    nextImage.onload = () => {
      if (isActive) {
        setImage(nextImage);
      }
    };
    nextImage.onerror = () => {
      if (isActive) {
        setImage(null);
      }
    };
    nextImage.src = getTwemojiUrl(emoji);

    return () => {
      isActive = false;
    };
  }, [emoji, emojiDesignId]);

  return image;
}

function loadEmojiDesignId(): EmojiDesignId {
  try {
    const savedDesignId = localStorage.getItem(EMOJI_DESIGN_KEY);

    if (savedDesignId === "twemoji" || savedDesignId === "native") {
      return savedDesignId;
    }
  } catch {
    return "twemoji";
  }

  return "twemoji";
}

function saveEmojiDesignId(designId: EmojiDesignId) {
  try {
    localStorage.setItem(EMOJI_DESIGN_KEY, designId);
  } catch {
    // Design choice is recoverable; editing should keep working without storage.
  }
}
