import { Resend } from "resend";
import type { Slot } from "./types";
import { generateICS } from "./ics";
import { OWNER } from "@/config";

export async function sendBookingEmail(
  slot: Slot,
  requesterName?: string,
  requesterEmail?: string
): Promise<{ success: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const ownerEmail = OWNER.email;

  if (!apiKey || !ownerEmail) {
    console.warn("Missing RESEND_API_KEY or OWNER_EMAIL — skipping email");
    return { success: true };
  }

  const resend = new Resend(apiKey);
  const icsContent = generateICS(slot, requesterName, requesterEmail);

  const startDate = new Date(slot.start);
  const dateStr = startDate.toLocaleDateString("pt-BR", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const timeStr = startDate.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });

  const subject = `Reserva de Quadra: ${slot.court} — ${dateStr} às ${timeStr}`;
  const body = [
    `Uma quadra de tênis foi reservada!`,
    ``,
    `Quadra: ${slot.court}`,
    `Data: ${dateStr}`,
    `Horário: ${timeStr}`,
    `Clima: ${slot.weather.description}, ${slot.weather.temperature}°C (${slot.weather.rainProbability}% chuva)`,
    requesterName ? `Reservado por: ${requesterName}` : null,
    requesterEmail ? `Contato: ${requesterEmail}` : null,
    ``,
    `Um arquivo .ics está anexado.`,
  ]
    .filter((line) => line !== null)
    .join("\n");

  try {
    await resend.emails.send({
      from: `Reserva Tênis <onboarding@resend.dev>`,
      to: ownerEmail,
      subject,
      text: body,
      attachments: [
        {
          filename: "reserva-tenis.ics",
          content: Buffer.from(icsContent).toString("base64"),
          contentType: "text/calendar",
        },
      ],
    });
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("Failed to send email:", message);
    return { success: false, error: message };
  }
}
