import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { ItemType } from "@prisma/client";
import { serverError } from "@/utils/responses";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const filter: { itemType?: ItemType } = {};
  const item_type = searchParams.get("item_type");
  if (item_type === ItemType.RAW || item_type === ItemType.PRODUCT) {
    filter.itemType = item_type;
  }

  try {
    if (item_type === ItemType.RAW || item_type == null) {
      const missingRawMaterials = await prisma.rawMaterial.findMany({
        where: { isActive: true, inventoryItems: { none: {} } },
        select: { id: true, defaultUnitId: true },
      });
      if (missingRawMaterials.length > 0) {
        await prisma.inventoryItem.createMany({
          data: missingRawMaterials.map((rm) => ({
            itemType: ItemType.RAW,
            rawMaterialId: rm.id,
            defaultUnitId: rm.defaultUnitId ?? null,
          })),
        });
      }
    }

    if (item_type === ItemType.PRODUCT || item_type == null) {
      const missingVariants = await prisma.productVariant.findMany({
        where: { isActive: true, inventoryItems: { none: {} } },
        select: { id: true, defaultUnitId: true },
      });
      if (missingVariants.length > 0) {
        await prisma.inventoryItem.createMany({
          data: missingVariants.map((pv) => ({
            itemType: ItemType.PRODUCT,
            productVariantId: pv.id,
            defaultUnitId: pv.defaultUnitId ?? null,
          })),
        });
      }
    }

    const results = await prisma.inventoryItem.findMany({
      where: filter,
      include: {
        rawMaterial: {
          include: {
            defaultUnit: true,
          },
        },
        productVariant: {
          include: {
            product: true,
            defaultUnit: true,
          },
        },
        inventoryLots: {
          include: {
            unit: true,
          },
        }
      }
    })
    return NextResponse.json(results);
  } catch (e) {
    return serverError('summary', 'fetch', e)
  }
}
