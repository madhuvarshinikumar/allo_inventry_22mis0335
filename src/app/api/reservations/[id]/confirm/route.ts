import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: reservationId } = await params;

    await prisma.$transaction(async (tx) => {
      // Lock the reservation row for update
      const reservations = await tx.$queryRaw<any[]>`
        SELECT * FROM "Reservation"
        WHERE id = ${reservationId}
        FOR UPDATE
      `;

      const reservation = reservations[0];

      if (!reservation) {
        throw new Error("RESERVATION_NOT_FOUND");
      }

      // Check if reservation has expired
      if (new Date() > new Date(reservation.expiresAt)) {
        throw new Error("RESERVATION_EXPIRED");
      }

      // Check if already confirmed or released
      if (reservation.status !== "PENDING") {
        throw new Error("INVALID_STATUS");
      }

      // Update reservation status
      await tx.reservation.update({
        where: { id: reservationId },
        data: { status: "CONFIRMED" },
      });
    });

    const updatedReservation = await prisma.reservation.findUnique({
      where: { id: reservationId },
    });

    return NextResponse.json(updatedReservation, { status: 200 });
  } catch (error: any) {
    if (error.message === "RESERVATION_NOT_FOUND") {
      return NextResponse.json(
        { error: "Reservation not found" },
        { status: 404 }
      );
    }
    if (error.message === "RESERVATION_EXPIRED") {
      return NextResponse.json(
        { error: "Reservation has expired" },
        { status: 410 }
      );
    }
    if (error.message === "INVALID_STATUS") {
      return NextResponse.json(
        { error: "Reservation is not pending" },
        { status: 400 }
      );
    }

    console.error("Confirm error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
