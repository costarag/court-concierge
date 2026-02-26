"use client";

type Props = {
  code: number;
  className?: string;
};

function getWeatherEmoji(code: number): string {
  if (code === 0) return "\u2600\uFE0F";
  if (code <= 2) return "\u26C5";
  if (code === 3) return "\u2601\uFE0F";
  if (code >= 45 && code <= 48) return "\u{1F32B}\uFE0F";
  if (code >= 51 && code <= 57) return "\u{1F327}\uFE0F";
  if (code >= 61 && code <= 67) return "\u{1F327}\uFE0F";
  if (code >= 71 && code <= 77) return "\u2744\uFE0F";
  if (code >= 80 && code <= 82) return "\u{1F326}\uFE0F";
  if (code >= 85 && code <= 86) return "\u{1F328}\uFE0F";
  if (code >= 95) return "\u26A1";
  return "\u2753";
}

export default function WeatherIcon({ code, className }: Props) {
  return (
    <span className={className} role="img" aria-label="clima">
      {getWeatherEmoji(code)}
    </span>
  );
}
