import { prisma } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const {
      inventoryId,
      quantity,
      idempotencyKey,
    } = body;

    // Validate input
    if (!inventoryId || !quantity || quantity <= 0) {
      return NextResponse.json(
        { error: "Invalid input" },
        { status: 400 }
      );
    }

    // Check for idempotency: if same key exists, return existing reservation
    if (idempotencyKey) {
      const existingReservation = await prisma.reservation.findUnique({
        where: { idempotencyKey },
      });
      if (existingReservation) {
        return NextResponse.json(existingReservation, { status: 200 });
      }
    }

    // Use transaction with FOR UPDATE to handle concurrency safely
    const reservation = await prisma.$transaction(async (tx) => {
      // Lock the inventory row for update
      const inventoryRows = await tx.$queryRaw<any[]>`
        SELECT "id", "totalUnits", "reservedUnits" 
        FROM "Inventory" 
        WHERE id = ${inventoryId}
        FOR UPDATE
      `;

      const inventory = inventoryRows[0];

      if (!inventory) {
        throw new Error("INVENTORY_NOT_FOUND");
      }

      const availableUnits = inventory.totalUnits - inventory.reservedUnits;

      if (availableUnits < quantity) {
        throw new Error("INSUFFICIENT_STOCK");
      }

      // Calculate expiry time (10 minutes from now)
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      // Create reservation
      const created = await tx.reservation.create({
        data: {
          inventoryId,
          quantity,
          status: "PENDING",
          expiresAt,
          idempotencyKey: idempotencyKey || undefined,
        },
      });

      // Increment reserved units
      await tx.inventory.update({
        where: { id: inventoryId },
        data: {
          reservedUnits: {
            increment: quantity,
          },
        },
      });

      return created;
    });

    return NextResponse.json(reservation, { status: 201 });
  } catch (error: any) {
    if (error.message === "INSUFFICIENT_STOCK") {
      return NextResponse.json(
        { error: "Not enough stock available" },
        { status: 409 }
      );
    }
    if (error.message === "INVENTORY_NOT_FOUND") {
      return NextResponse.json(
        { error: "Inventory not found" },
        { status: 404 }
      );
    }

    console.error("Reservation error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}