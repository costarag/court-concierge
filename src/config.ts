export const PLAY_HOUR_START = 7; // 7h
export const PLAY_HOUR_END = 22; // 22h (último horário às 21h)
export const SLOT_DURATION_MINUTES = 60;
export const LOOKAHEAD_DAYS = 14;

export const OWNER = {
  name: process.env.NEXT_PUBLIC_OWNER_NAME ?? "Ricardo",
  whatsapp: process.env.NEXT_PUBLIC_OWNER_WHATSAPP ?? "5551996233257",
  email: process.env.OWNER_EMAIL ?? "",
};

export const LOCATION = {
  latitude: -27.67746143782659,
  longitude: -48.51081905919706,
  timezone: "America/Sao_Paulo",
  name: process.env.NEXT_PUBLIC_VENUE_NAME ?? "Lemon Tennis Club",
  shortName: process.env.NEXT_PUBLIC_VENUE_SHORT_NAME ?? "Lemon",
  address: process.env.NEXT_PUBLIC_VENUE_ADDRESS ?? "Florianópolis, SC",
};
