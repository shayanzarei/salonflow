import { isUuid } from "@/lib/stripe-provisioning";
import pool from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

const MAX_PREP_FIELD_LEN = 2000;

export async function GET(_: NextRequest, { params }: Params) {
  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const result = await pool.query(
    `SELECT id, scheduled_for, meeting_link, duration_mins, focus_area,
            current_tools, biggest_challenge
     FROM demo_bookings
     WHERE id = $1
     LIMIT 1`,
    [id]
  );

  if (result.rows.length === 0) {
    return NextResponse.json({ error: "Demo booking not found" }, { status: 404 });
  }

  return NextResponse.json(result.rows[0]);
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    if (!isUuid(id)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const body = (await req.json()) as Record<string, unknown>;
    // Whitelist only these two fields.
    const currentToolsRaw =
      typeof body.currentTools === "string" ? body.currentTools.trim() : "";
    const biggestChallengeRaw =
      typeof body.biggestChallenge === "string"
        ? body.biggestChallenge.trim()
        : "";

    if (
      currentToolsRaw.length > MAX_PREP_FIELD_LEN ||
      biggestChallengeRaw.length > MAX_PREP_FIELD_LEN
    ) {
      return NextResponse.json(
        { error: `Fields must be at most ${MAX_PREP_FIELD_LEN} characters` },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `UPDATE demo_bookings
       SET current_tools = $2,
           biggest_challenge = $3,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id`,
      [id, currentToolsRaw || null, biggestChallengeRaw || null]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Demo booking not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error updating demo booking prep details", error);
    return NextResponse.json(
      { error: "Failed to update booking details" },
      { status: 500 }
    );
  }
}
