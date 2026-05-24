import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * This endpoint cleans up expired reservations
 * Can be called by a Vercel Cron job, external scheduler, or lazily on demand
 * 
 * How to use with Vercel Cron:
 * Add to vercel.json:
 * {
 *   "crons": [
 *     {
 *       "path": "/api/cron/cleanup-expired-reservations",
 *       "schedule": "0 * * * *"
 *     }
 *   ]
 * }
 */
export async function POST(request: Request) {
  // Verify cron secret if provided
  const authHeader = request.headers.get("authorization");
  if (
    process.env.CRON_SECRET &&
    authHeader !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    // Find all expired pending/expired reservations
    const expiredReservations = await prisma.reservation.findMany({
      where: {
        status: {
          in: ["PENDING", "EXPIRED"],
        },
        expiresAt: {
          lt: new Date(),
        },
      },
    });

    let releasedCount = 0;

    // Release each expired reservation
    for (const reservation of expiredReservations) {
      await prisma.$transaction(async (tx) => {
        // Mark as expired
        await tx.reservation.update({
          where: { id: reservation.id },
          data: { status: "EXPIRED" },
        });

        // Release the reserved units
        await tx.inventory.update({
          where: { id: reservation.inventoryId },
          data: {
            reservedUnits: {
              decrement: reservation.quantity,
            },
          },
        });
      });

      releasedCount++;
    }

    return NextResponse.json({
      success: true,
      releasedCount,
      message: `Released ${releasedCount} expired reservations`,
    });
  } catch (error) {
    console.error("Cleanup error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

// Alternative GET endpoint for manual testing
export async function GET(request: Request) {
  // Only allow in development or with proper authorization
  if (
    process.env.NODE_ENV === "production" &&
    request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    return NextResponse.json(
      { error: "Not allowed in production" },
      { status: 403 }
    );
  }

  return POST(request);
}
