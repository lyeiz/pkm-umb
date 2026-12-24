import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

function normalizeOptionalDate(value?: string | null): Date | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00.000Z`);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
  );
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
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

    const normalizedOrderDate = normalizeOptionalDate(orderDate);

    const updatedProduct = await prisma.product.update({
      where: { id },
      data: {
        name: String(name),
        barcode: barcode ? String(barcode) : null,
        sku: sku ? String(sku) : null,
        ...(normalizedOrderDate ? { orderDate: normalizedOrderDate } : {}),
        expiryDate: normalizeOptionalDate(expiryDate),
        buyPrice: Number(buyPrice),
        sellPrice: Number(sellPrice),
        stock: Number(stock),
        minStock: Number(minStock),
        categoryId,
      },
      include: { category: true },
    });

    return NextResponse.json(updatedProduct);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        {
          error:
            "Kombinasi SKU & Tanggal Pesanan (atau Barcode) sudah digunakan item lain",
        },
        { status: 409 }
      );
    }
    console.error("PUT Product Error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui produk" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    await prisma.product.delete({
      where: { id },
    });

    return NextResponse.json({ message: "Produk berhasil dihapus" });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return NextResponse.json(
        { error: "Produk memiliki riwayat transaksi sehingga tidak dapat dihapus permanen" },
        { status: 409 }
      );
    }
    console.error("DELETE Product Error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus produk" },
      { status: 500 }
    );
  }
}
