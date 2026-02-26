"use client";

type Props = {
  mm: number;
  className?: string;
};

function getRainLevel(mm: number): { icon: string; label: string } {
  if (mm === 0) return { icon: "\u2728", label: "Seco" }; // sparkles = dry
  if (mm < 2) return { icon: "\uD83D\uDCA7", label: "Pouca chuva" }; // 1 drop
  if (mm < 8) return { icon: "\uD83D\uDCA7\uD83D\uDCA7", label: "Chuva moderada" }; // 2 drops
  return { icon: "\uD83D\uDCA7\uD83D\uDCA7\uD83D\uDCA7", label: "Muita chuva" }; // 3 drops
}

export default function RainIndicator({ mm, className }: Props) {
  const { icon, label } = getRainLevel(mm);

  return (
    <span
      className={`cursor-default ${className ?? ""}`}
      title={`${label} — ${mm}mm acumulados nas últimas 12h`}
      role="img"
      aria-label={`${mm}mm de chuva nas últimas 12 horas`}
    >
      {icon}
    </span>
  );
}
