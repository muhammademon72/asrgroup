import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// Prevent Next.js from caching this route in production
export const dynamic = 'force-dynamic';

// Delete ALL application data — requisitions, dropdown options, and users.
// Admin accounts (role = "Admin") are PRESERVED so the operator can still
// log in afterwards (typically to import a fresh backup). RequisitionItems
// are cascade-deleted with their parent Requisition (see schema).
//
// All three deletes run inside a single $transaction so the operation is
// atomic: if any step fails (e.g. user deletion errors out), the whole
// thing rolls back and NO data is removed. This prevents the partial-
// destruction failure mode where requisitions/options get wiped while
// users survive.
export async function DELETE() {
  try {
    const deleted = await db.$transaction(
      async (tx) => {
        // RequisitionItem cascades from Requisition, so deleting requisitions
        // removes their items too.
        const reqs = await tx.requisition.deleteMany({});
        const opts = await tx.dropdownOption.deleteMany({});
        const users = await tx.user.deleteMany({
          where: { role: { not: "Admin" } },
        });
        return {
          requisitions: reqs.count,
          options: opts.count,
          users: users.count,
        };
      },
      { timeout: 30000 }
    );

    return NextResponse.json({
      message: "All data deleted.",
      deleted: { ...deleted, adminsPreserved: true },
    });
  } catch (error) {
    console.error("Delete-all error:", error);
    const msg = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: "Failed to delete all data (rolled back — no data removed)", debug: msg },
      { status: 500 }
    );
  }
}
