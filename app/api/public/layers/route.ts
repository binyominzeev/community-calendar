import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const layers = await prisma.publicLayer.findMany({
    where: { publicName: { not: null }, tagId: { not: null } },
    select: { id: true, publicName: true, description: true },
    orderBy: { id: "asc" },
  });
  return NextResponse.json({ layers }, { headers: { "Cache-Control": "no-store" } });
}
