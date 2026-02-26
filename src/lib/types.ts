export type SlotWeather = {
  temperature: number;
  description: string;
  code: number; // WMO weather code
  rainProbability: number;
};

export type Slot = {
  id: string;
  start: string; // ISO datetime
  end: string; // ISO datetime
  court: string;
  weather: SlotWeather;
};

export type LocationWeather = {
  temperature: number;
  description: string;
  code: number;
  precipitation24h: number; // mm in last 24 hours
};

export type SlotsResponse = {
  slots: Slot[];
  locationWeather: LocationWeather | null;
  generatedAt: string;
};

export type BookRequest = {
  slot: Slot;
  requesterName?: string;
  requesterEmail?: string;
};

export type BookResponse = {
  success: boolean;
  message: string;
};

export type CourtAvailability = {
  court: string;
  start: string;
  end: string;
};

export type HourlyWeather = {
  time: string; // ISO datetime
  temperature: number;
  weatherCode: number;
  rainProbability: number;
  precipitation: number; // mm per hour
};
