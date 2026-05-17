export type EmojiDesignId = "native" | "twemoji";

export type EmojiDesign = {
  id: EmojiDesignId;
  label: string;
  description: string;
  sampleEmoji: string;
};

export const EMOJI_DESIGNS: EmojiDesign[] = [
  {
    id: "native",
    label: "端末の絵文字",
    description: "スマホで見慣れた表示",
    sampleEmoji: "😂",
  },
  {
    id: "twemoji",
    label: "X風",
    description: "投稿になじみやすい見た目",
    sampleEmoji: "😂",
  },
];

const TWEMOJI_BASE_URL =
  "https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg";

export function getTwemojiUrl(emoji: string) {
  return `${TWEMOJI_BASE_URL}/${toTwemojiCodePoint(emoji)}.svg`;
}

function toTwemojiCodePoint(emoji: string) {
  return Array.from(emoji)
    .map((character) => character.codePointAt(0))
    .filter((codePoint): codePoint is number => Boolean(codePoint))
    .map((codePoint) => codePoint.toString(16))
    .join("-");
}
