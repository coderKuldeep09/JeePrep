import type { DbClient } from "@/db";

export type LoginMethod = "password" | "password_otp" | "register" | "google";

/** Record every login/signup event for the admin student activity monitor. */
export async function recordUserLogin(
  db: DbClient,
  userId: number,
  method: LoginMethod,
  req?: Request,
  loggedInAt?: string
): Promise<void> {
  try {
    const forwarded = req?.headers.get("x-forwarded-for") || "";
    const ipAddress =
      forwarded.split(",")[0]?.trim() ||
      req?.headers.get("x-real-ip")?.trim() ||
      null;
    const rawUa = req?.headers.get("user-agent")?.trim() || "";
    const userAgent = rawUa ? rawUa.slice(0, 200) : null;

    await db.execute(
      `INSERT INTO user_logins (user_id, method, ip_address, user_agent, logged_in_at)
       VALUES (?, ?, ?, ?, ?)`,
      [userId, method, ipAddress, userAgent, loggedInAt ?? new Date().toISOString()]
    );
  } catch (err) {
    console.error("Failed recording user login:", err);
  }
}
