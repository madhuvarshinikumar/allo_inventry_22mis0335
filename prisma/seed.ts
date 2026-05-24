import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  // Clear existing data
  await prisma.reservation.deleteMany({});
  await prisma.inventory.deleteMany({});
  await prisma.product.deleteMany({});
  await prisma.warehouse.deleteMany({});

  // Create warehouses
  const warehouse1 = await prisma.warehouse.create({
    data: {
      name: "Chennai Warehouse",
    },
  });

  const warehouse2 = await prisma.warehouse.create({
    data: {
      name: "Bangalore Warehouse",
    },
  });

  const warehouse3 = await prisma.warehouse.create({
    data: {
      name: "Mumbai Warehouse",
    },
  });

  // Create products
  const product1 = await prisma.product.create({
    data: {
      name: "iPhone 15 Pro",
    },
  });

  const product2 = await prisma.product.create({
    data: {
      name: "Samsung Galaxy S25",
    },
  });

  const product3 = await prisma.product.create({
    data: {
      name: "Google Pixel 9",
    },
  });

  const product4 = await prisma.product.create({
    data: {
      name: "OnePlus 13",
    },
  });

  // Create inventory entries with good stock levels for testing
  await prisma.inventory.createMany({
    data: [
      // iPhone 15 Pro
      {
        productId: product1.id,
        warehouseId: warehouse1.id,
        totalUnits: 50,
        reservedUnits: 0,
      },
      {
        productId: product1.id,
        warehouseId: warehouse2.id,
        totalUnits: 30,
        reservedUnits: 0,
      },
      {
        productId: product1.id,
        warehouseId: warehouse3.id,
        totalUnits: 20,
        reservedUnits: 0,
      },
      // Samsung Galaxy S25
      {
        productId: product2.id,
        warehouseId: warehouse1.id,
        totalUnits: 40,
        reservedUnits: 0,
      },
      {
        productId: product2.id,
        warehouseId: warehouse2.id,
        totalUnits: 35,
        reservedUnits: 0,
      },
      {
        productId: product2.id,
        warehouseId: warehouse3.id,
        totalUnits: 25,
        reservedUnits: 0,
      },
      // Google Pixel 9
      {
        productId: product3.id,
        warehouseId: warehouse1.id,
        totalUnits: 60,
        reservedUnits: 0,
      },
      {
        productId: product3.id,
        warehouseId: warehouse2.id,
        totalUnits: 45,
        reservedUnits: 0,
      },
      // OnePlus 13
      {
        productId: product4.id,
        warehouseId: warehouse3.id,
        totalUnits: 100,
        reservedUnits: 0,
      },
    ],
  });

  console.log("✓ Database seeded successfully");
  console.log("Created 3 warehouses and 4 products with inventory entries");
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });