import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireActiveUser } from "@/lib/auth-sync";

function normalizeDateOnly(value?: string | null): Date {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00.000Z`);
  }
  if (value) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return new Date(
        Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
      );
    }
  }
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

// GET: Mengambil daftar produk
export async function GET() {
  try {
    const auth = await requireActiveUser();
    if (auth.errorResponse) return auth.errorResponse;

    const products = await prisma.product.findMany({
      include: {
        category: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });
    return NextResponse.json(products);
  } catch (err) {
    console.error("Error GET products:", err);
    return NextResponse.json(
      { error: "Gagal mengambil data produk" },
      { status: 500 }
    );
  }
}

// POST: Menyimpan produk baru (mendukung composite key SKU + Tanggal Pesanan)
export async function POST(request: Request) {
  try {
    const auth = await requireActiveUser();
    if (auth.errorResponse) return auth.errorResponse;

    const body = await request.json();
    const {
      name,
      barcode,
      sku,
      orderDate,
      expiryDate,
      buyPrice,
      sellPrice,
      stock,
      minStock,
      categoryId,
    } = body;

    // Validasi kelengkapan data utama
    if (!name || !categoryId || buyPrice === undefined || sellPrice === undefined) {
      return NextResponse.json(
        { error: "Data utama produk wajib diisi" },
        { status: 400 }
      );
    }

    // Penyusunan objek data produk yang fleksibel & type-safe
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const productData: any = {
      name: String(name),
      buyPrice: Number(buyPrice),
      sellPrice: Number(sellPrice),
      stock: Number(stock) || 0,
      minStock: Number(minStock) || 5,
      categoryId: categoryId,
      orderDate: normalizeDateOnly(orderDate),
      expiryDate: expiryDate ? normalizeDateOnly(expiryDate) : null,
    };

    if (barcode) productData.barcode = String(barcode);
    if (sku) productData.sku = String(sku);

    const newProduct = await prisma.product.create({
      data: productData,
      include: {
        category: true,
      },
    });

    return NextResponse.json(newProduct, { status: 201 });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json(
        {
          error:
            "Kombinasi SKU & Tanggal Pesanan (atau Barcode) sudah terdaftar. Gunakan tanggal pesanan berbeda untuk batch baru.",
        },
        { status: 409 }
      );
    }
    console.error("Error POST product:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan data produk ke database" },
      { status: 500 }
    );
  }
}