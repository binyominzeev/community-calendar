import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { triggerSyncAll } from "@/lib/google-sync";
import { applyPeopleBulkAction } from "@/lib/people-bulk";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const result = await applyPeopleBulkAction(prisma, body);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
  if (result.tagsAdded || result.eventsUpdated) triggerSyncAll();
  return NextResponse.json(result);
}
