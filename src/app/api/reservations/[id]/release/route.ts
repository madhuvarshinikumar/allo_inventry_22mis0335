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

      // Only allow releasing pending or expired reservations
      if (!["PENDING", "EXPIRED"].includes(reservation.status)) {
        throw new Error("CANNOT_RELEASE");
      }

      // Update reservation status
      await tx.reservation.update({
        where: { id: reservationId },
        data: { status: "RELEASED" },
      });

      // Decrement reserved units in inventory
      await tx.inventory.update({
        where: { id: reservation.inventoryId },
        data: {
          reservedUnits: {
            decrement: reservation.quantity,
          },
        },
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
    if (error.message === "CANNOT_RELEASE") {
      return NextResponse.json(
        { error: "Cannot release a confirmed or already released reservation" },
        { status: 400 }
      );
    }

    console.error("Release error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
