import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// Prevent Next.js from caching this route in production
export const dynamic = 'force-dynamic';

// Delete ALL application data — requisitions, dropdown options, and users.
// Admin accounts (role = "Admin") are PRESERVED so the operator can still
// log in afterwards (typically to import a fresh backup). RequisitionItems
// are cascade-deleted with their parent Requisition (see schema).
export async function DELETE() {
  try {
    // Delete in dependency-safe order. RequisitionItem cascades from
    // Requisition, so deleting requisitions removes their items too.
    const reqs = await db.requisition.deleteMany({});
    const opts = await db.dropdownOption.deleteMany({});
    const users = await db.user.deleteMany({
      where: { role: { not: "Admin" } },
    });

    return NextResponse.json({
      message: "All data deleted.",
      deleted: {
        requisitions: reqs.count,
        options: opts.count,
        users: users.count,
        adminsPreserved: true,
      },
    });
  } catch (error) {
    console.error("Delete-all error:", error);
    const msg = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: "Failed to delete all data", debug: msg },
      { status: 500 }
    );
  }
}
