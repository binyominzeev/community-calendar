import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (
    !body || typeof body !== "object" || !("layerId" in body) ||
    typeof body.layerId !== "number" || !Number.isSafeInteger(body.layerId) || body.layerId <= 0 ||
    !("isPublic" in body) || typeof body.isPublic !== "boolean"
  ) {
    return NextResponse.json({ error: "Invalid publication settings" }, { status: 400 });
  }
  const { layerId, isPublic } = body;
  const result = await prisma.$transaction(async (tx) => {
    const layer = await tx.publicLayer.findUnique({ where: { id: layerId } });
    if (!layer?.tagId) return null;
    return tx.event.updateMany({
      where: { isPublic: !isPublic, person: { personTags: { some: { tagId: layer.tagId } } } },
      data: { isPublic },
    });
  });
  if (!result) return NextResponse.json({ error: "Layer tag not found. Save the layer settings first." }, { status: 400 });
  return NextResponse.json({ updated: result.count });
}
