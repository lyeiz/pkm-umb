import { NextResponse } from "next/server";
import { ReportType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireActiveUser } from "@/lib/auth-sync";

function getStartAndEndOfDay(ref = new Date()) {
  const start = new Date(ref);
  start.setHours(0, 0, 0, 0);
  const end = new Date(ref);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

// GET: Ambil riwayat laporan audit trail (Akhir Hari & By Request) + info sesi saat ini
export async function GET() {
  const auth = await requireActiveUser();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { start, end } = getStartAndEndOfDay();

    const [logs, todayRequestCount] = await Promise.all([
      prisma.reportLog.findMany({
        include: {
          generatedBy: {
            select: {
              id: true,
              name: true,
              role: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
        take: 100,
      }),
      prisma.reportLog.count({
        where: {
          type: ReportType.BY_REQUEST,
          createdAt: {
            gte: start,
            lte: end,
          },
        },
      }),
    ]);

    return NextResponse.json({
      logs,
      todayRequestCount,
      nextRequestNumber: todayRequestCount + 1,
      currentUser: {
        id: auth.user.id,
        name: auth.user.name,
        role: auth.user.role,
      },
    });
  } catch (error) {
    console.error("GET Report Audit Error:", error);
    return NextResponse.json(
      { error: "Gagal memuat riwayat laporan" },
      { status: 500 }
    );
  }
}

// POST: Buat catatan laporan resmi (END_OF_DAY atau BY_REQUEST) dengan stempel otomatis dari sesi server
export async function POST(request: Request) {
  const auth = await requireActiveUser();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const rawType = String(body.type || "").toUpperCase();
    if (rawType !== "END_OF_DAY" && rawType !== "BY_REQUEST") {
      return NextResponse.json(
        { error: "Jenis laporan tidak valid (gunakan END_OF_DAY atau BY_REQUEST)" },
        { status: 400 }
      );
    }

    const reportType =
      rawType === "END_OF_DAY" ? ReportType.END_OF_DAY : ReportType.BY_REQUEST;

    const requestedBy =
      typeof body.requestedBy === "string" ? body.requestedBy.trim() : "";
    if (reportType === ReportType.BY_REQUEST && !requestedBy) {
      return NextResponse.json(
        { error: "Field 'Request oleh' wajib diisi untuk Laporan By Request" },
        { status: 400 }
      );
    }

    const now = new Date();
    const { start: todayStart, end: todayEnd } = getStartAndEndOfDay(now);

    let periodStart: Date | null = null;
    let periodEnd: Date | null = null;

    if (reportType === ReportType.END_OF_DAY) {
      periodStart = todayStart;
      periodEnd = now;
    } else {
      if (body.startDate) {
        const parsedStart = new Date(String(body.startDate));
        if (!Number.isNaN(parsedStart.getTime())) periodStart = parsedStart;
      }
      if (body.endDate) {
        const parsedEnd = new Date(String(body.endDate));
        if (!Number.isNaN(parsedEnd.getTime())) {
          if (/^\d{4}-\d{2}-\d{2}$/.test(String(body.endDate))) {
            parsedEnd.setUTCHours(23, 59, 59, 999);
          }
          periodEnd = parsedEnd;
        }
      }
    }

    // Hitung ringkasan transaksi nyata pada periode laporan
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const saleWhere: any = {};
    if (periodStart || periodEnd) {
      saleWhere.createdAt = {};
      if (periodStart) saleWhere.createdAt.gte = periodStart;
      if (periodEnd) saleWhere.createdAt.lte = periodEnd;
    }

    const matchingSales = await prisma.sale.findMany({
      where: saleWhere,
      include: {
        items: {
          select: { quantity: true },
        },
      },
    });

    const totalRevenue = matchingSales.reduce(
      (sum, s) => sum + Number(s.totalAmount || 0),
      0
    );
    const totalTrx = matchingSales.length;
    const totalItemsSold = matchingSales.reduce(
      (sum, s) => sum + s.items.reduce((acc, i) => acc + i.quantity, 0),
      0
    );

    // Hitung urutan "laporan ke-n" otomatis per hari untuk BY_REQUEST
    let reportNumber: number | null = null;
    if (reportType === ReportType.BY_REQUEST) {
      const todayCount = await prisma.reportLog.count({
        where: {
          type: ReportType.BY_REQUEST,
          createdAt: {
            gte: todayStart,
            lte: todayEnd,
          },
        },
      });
      reportNumber = todayCount + 1;
    }

    const notes =
      typeof body.notes === "string" && body.notes.trim()
        ? body.notes.trim()
        : null;

    // Identitas pembuat/operator SELALU diambil dari sesi server (auth.user.id) agar tidak bisa dimanipulasi
    const created = await prisma.reportLog.create({
      data: {
        type: reportType,
        reportNumber,
        reportDate: now,
        periodStart,
        periodEnd,
        totalRevenue,
        totalTrx,
        totalItemsSold,
        generatedById: auth.user.id,
        requestedBy: reportType === ReportType.BY_REQUEST ? requestedBy : null,
        notes,
      },
      include: {
        generatedBy: {
          select: {
            id: true,
            name: true,
            role: true,
          },
        },
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST Report Audit Error:", error);
    return NextResponse.json(
      { error: "Gagal mencatat laporan resmi" },
      { status: 500 }
    );
  }
}
