import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// Prevent Next.js from caching this route in production
export const dynamic = 'force-dynamic';

// Simple hash function (must match login / signup / change-password routes)
function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

// Forgot / reset password — no email service available, so we verify identity
// with Email + Employee ID (both of which only the real account owner knows).
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, employeeId, newPassword, confirmPassword } = body;

    // Basic presence checks
    if (!email?.trim() || !employeeId?.trim() || !newPassword || !confirmPassword) {
      return NextResponse.json(
        { error: "Email, Employee ID, New Password and Confirm Password are required" },
        { status: 400 }
      );
    }

    if (newPassword.length < 4) {
      return NextResponse.json(
        { error: "New password must be at least 4 characters" },
        { status: 400 }
      );
    }

    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: "Passwords do not match" },
        { status: 400 }
      );
    }

    // Find the user by email (stored lowercased + trimmed) AND employee ID
    // (employee ID is stored in mixed case, so compare case-insensitively).
    const normalizedEmail = email.toLowerCase().trim();
    const normalizedEmpId = employeeId.trim().toUpperCase();

    const user = await db.user.findFirst({
      where: { email: normalizedEmail },
    });

    // Verify BOTH email and employee ID match — this is the identity proof.
    // Do not reveal which one is wrong (avoids account enumeration).
    if (!user || (user.employeeId || "").trim().toUpperCase() !== normalizedEmpId) {
      return NextResponse.json(
        { error: "No account found with this Email and Employee ID combination." },
        { status: 404 }
      );
    }

    // Update the password (hashed, same scheme as signup / change-password)
    await db.user.update({
      where: { id: user.id },
      data: { password: simpleHash(newPassword) },
    });

    return NextResponse.json({
      message: "Password reset successfully. You can now sign in with your new password.",
    });
  } catch (error) {
    console.error("Reset password error:", error);
    return NextResponse.json(
      { error: "Failed to reset password. Please try again." },
      { status: 500 }
    );
  }
}
