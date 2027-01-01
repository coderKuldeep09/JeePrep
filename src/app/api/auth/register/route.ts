import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded, hashPassword } from "@/db/seed";
import { issueRegistrationOtp } from "@/lib/otp-email";

const RegisterSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
  target_exam: z.string().trim().min(2).max(50).optional(),
});

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const { name, email, password, target_exam } = parsed.data;
    const db = await getDb();

    const existing = await db.queryOne<{ id: number }>(
      "SELECT id FROM users WHERE email = ?",
      [email]
    );
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists" },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(password);
    const otpChallenge = await issueRegistrationOtp(db, {
      name,
      email,
      passwordHash,
      targetExam: target_exam ?? "JEE Main 2027",
    });

    return NextResponse.json({
      requiresOtp: true,
      ...otpChallenge,
    });
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json({ error: "Registration OTP failed" }, { status: 500 });
  }
}
