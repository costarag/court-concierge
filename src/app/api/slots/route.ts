import { NextResponse } from "next/server";
import { getMergedSlots } from "@/lib/merge-slots";
import type { SlotsResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { slots, locationWeather } = await getMergedSlots();
    const response: SlotsResponse = {
      slots,
      locationWeather,
      generatedAt: new Date().toISOString(),
    };
    return NextResponse.json(response);
  } catch (err) {
    console.error("Failed to fetch slots:", err);
    return NextResponse.json(
      { slots: [], locationWeather: null, generatedAt: new Date().toISOString(), error: "Failed to fetch slots" },
      { status: 500 }
    );
  }
}
