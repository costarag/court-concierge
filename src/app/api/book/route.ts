import { NextResponse } from "next/server";
import type { BookRequest, BookResponse } from "@/lib/types";
import { bookCourt } from "@/lib/letzplay";
import { createEvent } from "@/lib/google-calendar";
import { sendBookingEmail } from "@/lib/email";

export async function POST(request: Request) {
  try {
    const body: BookRequest = await request.json();
    const { slot, requesterName, requesterEmail } = body;

    if (!slot?.id || !slot?.start || !slot?.end || !slot?.court) {
      return NextResponse.json<BookResponse>(
        { success: false, message: "Invalid slot data" },
        { status: 400 }
      );
    }

    // Step 1: Book court on Letzplay
    const courtBooking = await bookCourt(slot.court, slot.start, slot.end);
    if (!courtBooking.success) {
      return NextResponse.json<BookResponse>(
        {
          success: false,
          message:
            courtBooking.error ?? "Failed to book court on Letzplay",
        },
        { status: 500 }
      );
    }

    // Step 2: Create Google Calendar event
    const eventId = await createEvent(slot, requesterName, requesterEmail);

    // Step 3: Send confirmation email
    const emailResult = await sendBookingEmail(
      slot,
      requesterName,
      requesterEmail
    );

    const message = [
      courtBooking.confirmationId
        ? `Court booked on Letzplay (ID ${courtBooking.confirmationId}).`
        : "Court booked on Letzplay.",
      eventId ? "Calendar event created." : "Calendar event skipped (no credentials).",
      emailResult.success
        ? "Confirmation email sent."
        : "Email skipped.",
    ].join(" ");

    return NextResponse.json<BookResponse>({ success: true, message });
  } catch (err) {
    console.error("Booking error:", err);
    return NextResponse.json<BookResponse>(
      { success: false, message: "An unexpected error occurred" },
      { status: 500 }
    );
  }
}
