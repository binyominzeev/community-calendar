import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const layers = await prisma.publicLayer.findMany({
    include: { tag: { select: { name: true } } },
    orderBy: { id: "asc" },
  });
  return NextResponse.json({ layers }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(req: NextRequest) {
  const body: unknown = await req.json();
  if (
    !body || typeof body !== "object" || !("id" in body) ||
    !Number.isSafeInteger(body.id) || !("publicName" in body) ||
    typeof body.publicName !== "string" || !("description" in body) ||
    typeof body.description !== "string" || body.publicName.length > 200 ||
    body.description.length > 2000
  ) {
    return NextResponse.json({ error: "Invalid layer settings" }, { status: 400 });
  }
  const layer = await prisma.publicLayer.findUnique({ where: { id: Number(body.id) } });
  if (!layer) return NextResponse.json({ error: "Layer not found" }, { status: 404 });

  const publicName = body.publicName.trim() || null;
  const tag = layer.tagId ? null : await prisma.tag.findUnique({ where: { name: layer.internalKey } });
  const tagId = layer.tagId ?? tag?.id ?? null;
  if (publicName && !tagId) {
    return NextResponse.json({ error: `The ${layer.internalKey} tag does not exist.` }, { status: 400 });
  }
  const updated = await prisma.publicLayer.update({
    where: { id: layer.id },
    data: { publicName, description: body.description.trim(), tagId },
    include: { tag: { select: { name: true } } },
  });
  return NextResponse.json({ layer: updated });
}
