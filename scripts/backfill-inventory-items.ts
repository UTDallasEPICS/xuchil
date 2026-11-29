import prisma from "../src/lib/db";
import { ItemType } from "@prisma/client";

/**
 * Creates missing InventoryItem rows for active product variants and raw materials
 * that don't have one yet, so they appear in inventory even with zero stock.
 * Idempotent: skips items that already have an InventoryItem row.
 */
async function main() {
  const [variants, rawMaterials] = await Promise.all([
    prisma.productVariant.findMany({
      where: { isActive: true, inventoryItems: { none: {} } },
      select: { id: true, defaultUnitId: true },
    }),
    prisma.rawMaterial.findMany({
      where: { isActive: true, inventoryItems: { none: {} } },
      select: { id: true, defaultUnitId: true },
    }),
  ]);

  let createdProducts = 0;
  for (const variant of variants) {
    await prisma.inventoryItem.create({
      data: {
        itemType: ItemType.PRODUCT,
        productVariantId: variant.id,
        defaultUnitId: variant.defaultUnitId ?? null,
      },
    });
    createdProducts += 1;
  }

  let createdRaw = 0;
  for (const rawMaterial of rawMaterials) {
    await prisma.inventoryItem.create({
      data: {
        itemType: ItemType.RAW,
        rawMaterialId: rawMaterial.id,
        defaultUnitId: rawMaterial.defaultUnitId ?? null,
      },
    });
    createdRaw += 1;
  }

  console.log(
    `Backfill complete. Created ${createdProducts} product inventory item(s) and ${createdRaw} raw material inventory item(s).`
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
