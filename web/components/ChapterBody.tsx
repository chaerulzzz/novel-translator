"use client";

import ReaderSettings, {
  useReaderPrefs,
  FONT_FAMILY_MAP,
  LINE_HEIGHT_MAP,
} from "@/components/ReaderSettings";

export default function ChapterBody({
  translatedText,
}: {
  translatedText: string;
}) {
  const { prefs, update, loaded } = useReaderPrefs();

  const paragraphs = translatedText.split("\n").filter((p) => p.trim());

  return (
    <div>
      {/* Settings toggle — top-right of reading area */}
      <div className="flex justify-end mb-4">
        <ReaderSettings prefs={prefs} onChange={update} />
      </div>

      {/* Chapter text */}
      <div
        className="space-y-4"
        style={
          loaded
            ? {
                fontSize: `${prefs.fontSize}px`,
                fontFamily: FONT_FAMILY_MAP[prefs.fontFamily],
                lineHeight: LINE_HEIGHT_MAP[prefs.lineHeight],
              }
            : undefined
        }
      >
        {paragraphs.map((paragraph, i) => (
          <p key={i} className="text-bright">
            {paragraph}
          </p>
        ))}
      </div>
    </div>
  );
}
