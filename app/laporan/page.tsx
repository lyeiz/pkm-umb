"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Download,
  Archive,
  TrendingUp,
  CheckCircle2,
  ChevronRight,
  Printer,
  MessageCircle,
  X,
  FileCheck2,
  ClipboardList,
  Lock,
  Clock,
} from "lucide-react";
import { buildWhatsAppReceiptUrl, formatRupiah } from "@/lib/format";

interface SaleItemRecord {
  productId: string;
  name: string;
  quantity: number;
  price: number;
  subtotal: number;
}

interface SaleRecord {
  id: string;
  invoiceNumber: string;
  totalAmount: number;
  paidAmount: number;
  changeAmount: number;
  paymentMethod: string;
  cashierName: string;
  createdAt: string;
  items: SaleItemRecord[];
}

interface ReportAuditRecord {
  id: string;
  type: "END_OF_DAY" | "BY_REQUEST";
  reportNumber: number | null;
  reportDate: string;
  periodStart: string | null;
  periodEnd: string | null;
  totalRevenue: number;
  totalTrx: number;
  totalItemsSold: number;
  generatedBy: {
    id: string;
    name: string;
    role: string;
  };
  requestedBy: string | null;
  notes: string | null;
  createdAt: string;
}

interface CurrentOperator {
  id: string;
  name: string;
  role: string;
}

export default function LaporanPage() {
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [methodFilter, setMethodFilter] = useState<"ALL" | "CASH" | "QRIS" | "DEBIT">("ALL");
  const [selectedSale, setSelectedSale] = useState<SaleRecord | null>(null);

  // Audit Trail & Reporting Resmi (Akhir Hari & By Request)
  const [auditLogs, setAuditLogs] = useState<ReportAuditRecord[]>([]);
  const [nextRequestNumber, setNextRequestNumber] = useState(1);
  const [currentOperator, setCurrentOperator] = useState<CurrentOperator | null>(null);
  const [reportModalType, setReportModalType] = useState<"END_OF_DAY" | "BY_REQUEST" | null>(null);
  const [requestedByInput, setRequestedByInput] = useState("");
  const [reportNotesInput, setReportNotesInput] = useState("");
  const [submittingReport, setSubmittingReport] = useState(false);
  const [reportError, setReportError] = useState("");
  const [toast, setToast] = useState("");
  const [auditRefreshKey, setAuditRefreshKey] = useState(0);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 4000);
  };

  useEffect(() => {
    let active = true;
    async function loadAuditTrail() {
      try {
        const res = await fetch("/api/reports/audit", { cache: "no-store" });
        if (!res.ok) return;
        const json = await res.json();
        if (!active) return;
        if (Array.isArray(json.logs)) setAuditLogs(json.logs);
        if (typeof json.nextRequestNumber === "number") {
          setNextRequestNumber(json.nextRequestNumber);
        }
        if (json.currentUser) setCurrentOperator(json.currentUser);
      } catch (err) {
        console.error("Gagal memuat audit trail laporan:", err);
      }
    }
    loadAuditTrail();
    return () => {
      active = false;
    };
  }, [auditRefreshKey]);

  useEffect(() => {
    let active = true;
    async function loadReports() {
      try {
        const params = new URLSearchParams();
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
        const query = params.toString() ? `?${params.toString()}` : "";

        const res = await fetch(`/api/reports/sales${query}`, { cache: "no-store" });
        if (!res.ok) throw new Error("API error");
        const raw = await res.json();
        if (!active) return;

        if (Array.isArray(raw)) {
          const mapped: SaleRecord[] = raw.map(
            (s: {
              id: string;
              invoiceNumber: string;
              totalAmount: number;
              paidAmount: number;
              changeAmount: number;
              paymentMethod: string;
              createdAt: string;
              cashier?: { name: string } | null;
              items?: Array<{
                productId: string;
                quantity: number;
                price: number;
                subtotal: number;
                product?: { name: string } | null;
              }>;
            }) => ({
              id: s.id,
              invoiceNumber: s.invoiceNumber,
              totalAmount: Number(s.totalAmount || 0),
              paidAmount: Number(s.paidAmount || 0),
              changeAmount: Number(s.changeAmount || 0),
              paymentMethod: s.paymentMethod || "CASH",
              cashierName: s.cashier?.name || "Kasir",
              createdAt: s.createdAt,
              items: (s.items || []).map((i) => ({
                productId: i.productId,
                name: i.product?.name || "Produk",
                quantity: i.quantity,
                price: i.price,
                subtotal: i.subtotal,
              })),
            })
          );
          setSales(mapped);
        }
      } catch (err) {
        console.error("Gagal memuat laporan:", err);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadReports();
    return () => {
      active = false;
    };
  }, [startDate, endDate]);

  const filteredSales = useMemo(() => {
    if (methodFilter === "ALL") return sales;
    return sales.filter((s) => s.paymentMethod.toUpperCase() === methodFilter);
  }, [sales, methodFilter]);

  const totalRevenue = useMemo(
    () => filteredSales.reduce((sum, s) => sum + s.totalAmount, 0),
    [filteredSales]
  );

  const totalUnitsSold = useMemo(
    () =>
      filteredSales.reduce(
        (sum, s) => sum + s.items.reduce((acc, item) => acc + item.quantity, 0),
        0
      ),
    [filteredSales]
  );

  const handleExportCSV = () => {
    if (filteredSales.length === 0) return;

    const headers = [
      "No. Nota",
      "Tanggal & Waktu",
      "Kasir",
      "Jumlah Item",
      "Total Bayar (Rp)",
      "Metode Pembayaran",
    ];
    const rows = filteredSales.map((s) => [
      s.invoiceNumber,
      new Date(s.createdAt).toLocaleString("id-ID"),
      s.cashierName,
      s.items.reduce((acc, i) => acc + i.quantity, 0),
      s.totalAmount,
      s.paymentMethod,
    ]);

    const csv =
      "\uFEFF" +
      [headers.join(","), ...rows.map((r) => r.map((c) => `"${c}"`).join(","))].join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Laporan_Penjualan_BerkahJaya_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSubmitOfficialReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportModalType) return;
    setReportError("");

    if (reportModalType === "BY_REQUEST" && !requestedByInput.trim()) {
      setReportError("Nama pihak yang meminta (Request oleh) wajib diisi.");
      return;
    }

    setSubmittingReport(true);
    try {
      const res = await fetch("/api/reports/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: reportModalType,
          requestedBy:
            reportModalType === "BY_REQUEST" ? requestedByInput.trim() : undefined,
          startDate: reportModalType === "BY_REQUEST" && startDate ? startDate : undefined,
          endDate: reportModalType === "BY_REQUEST" && endDate ? endDate : undefined,
          notes: reportNotesInput.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setReportError(data.error || "Gagal membuat laporan resmi.");
        return;
      }

      setReportModalType(null);
      setRequestedByInput("");
      setReportNotesInput("");
      setAuditRefreshKey((k) => k + 1);
      showToast(
        reportModalType === "END_OF_DAY"
          ? "Laporan Akhir Hari berhasil distempel dan dicatat."
          : `Laporan By Request (Laporan ke-${data.reportNumber}) berhasil dicatat.`
      );
    } catch {
      setReportError("Terjadi kesalahan jaringan saat menyimpan laporan.");
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleExportStampedCSV = (log: ReportAuditRecord) => {
    const stampedTime = new Date(log.reportDate).toLocaleString("id-ID", {
      dateStyle: "long",
      timeStyle: "medium",
    });
    const labelType =
      log.type === "END_OF_DAY"
        ? "Laporan Akhir Hari (End-of-Day)"
        : `Laporan By Request (Laporan ke-${log.reportNumber ?? 1})`;

    const metadataRows = [
      ["Jenis Laporan", labelType],
      ["Tanggal & Jam Stempel", stampedTime],
      ["Oleh (Operator / Kasir)", log.generatedBy?.name || "Operator"],
      ...(log.type === "BY_REQUEST"
        ? [["Request Oleh", log.requestedBy || "-"]]
        : []),
      ["Total Pendapatan (Rp)", String(log.totalRevenue)],
      ["Total Transaksi", String(log.totalTrx)],
      ["Total Item Terjual", String(log.totalItemsSold)],
      ...(log.notes ? [["Catatan", log.notes]] : []),
    ];

    const csv =
      "\uFEFF" +
      metadataRows
        .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
        .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const prefix =
      log.type === "END_OF_DAY"
        ? "Laporan_AkhirHari"
        : `Laporan_ByRequest_Ke${log.reportNumber ?? 1}`;
    link.download = `${prefix}_${new Date(log.reportDate).toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-extrabold tracking-[0.14em] text-[#16845B] uppercase mb-1">
            Analitik Toko
          </p>
          <h1 className="text-[26px] font-extrabold tracking-tight text-[#182230] leading-tight">
            Laporan Penjualan
          </h1>
          <p className="text-[13px] text-[#778397] mt-1">
            Tinjau performa penjualan nyata dari Kasir / POS dan unduh laporan CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setReportError("");
              setReportNotesInput("");
              setReportModalType("END_OF_DAY");
            }}
            className="h-11 px-4 rounded-xl border border-[#16845B] bg-white hover:bg-[#E8F7EF] text-[#16845B] text-xs font-bold inline-flex items-center justify-center gap-2 transition"
          >
            <FileCheck2 size={16} /> Tutup Hari (Akhir Hari)
          </button>

          <button
            type="button"
            onClick={() => {
              setReportError("");
              setRequestedByInput("");
              setReportNotesInput("");
              setReportModalType("BY_REQUEST");
            }}
            className="h-11 px-4 rounded-xl border border-[#E8EDF3] bg-white hover:bg-[#F6F8FB] text-[#182230] text-xs font-bold inline-flex items-center justify-center gap-2 transition"
          >
            <ClipboardList size={16} /> Laporan By Request
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filteredSales.length === 0}
            className="h-11 px-5 rounded-xl bg-[#16845B] hover:bg-[#116E4B] disabled:opacity-40 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-xs transition"
          >
            <Download size={16} /> Ekspor laporan
          </button>
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-[#E8F7EF] border border-[#16845B]/20 text-xs font-bold text-[#16845B]">
          <CheckCircle2 size={16} />
          <span>{toast}</span>
        </div>
      )}

      {/* 3 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-[#E8EDF3] shadow-2xs">
          <div className="flex items-start justify-between">
            <span className="text-[11px] font-bold tracking-wider text-[#778397] uppercase">
              Total Pendapatan
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#E8F7EF] text-[#16845B] flex items-center justify-center">
              <Archive size={18} />
            </div>
          </div>
          <div className="mt-3 text-2xl font-extrabold text-[#182230]">
            {loading ? "..." : formatRupiah(totalRevenue)}
          </div>
          <p className="mt-1.5 text-xs font-medium text-[#778397]">
            Berdasarkan filter aktif
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-[#E8EDF3] shadow-2xs">
          <div className="flex items-start justify-between">
            <span className="text-[11px] font-bold tracking-wider text-[#778397] uppercase">
              Total Transaksi
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#EAF1FF] text-[#477CCE] flex items-center justify-center">
              <TrendingUp size={18} />
            </div>
          </div>
          <div className="mt-3 text-2xl font-extrabold text-[#182230]">
            {loading ? "..." : filteredSales.length}
          </div>
          <p className="mt-1.5 text-xs font-medium text-[#778397]">
            Transaksi pada periode
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-[#E8EDF3] shadow-2xs">
          <div className="flex items-start justify-between">
            <span className="text-[11px] font-bold tracking-wider text-[#778397] uppercase">
              Total Item Terjual
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#F2EAFF] text-[#8C62CF] flex items-center justify-center">
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div className="mt-3 text-2xl font-extrabold text-[#182230]">
            {loading ? "..." : totalUnitsSold}
          </div>
          <p className="mt-1.5 text-xs font-medium text-[#778397]">
            Unit terjual pada periode
          </p>
        </div>
      </div>

      {/* Ringkasan Transaksi */}
      <div className="bg-white rounded-2xl border border-[#E8EDF3] shadow-2xs overflow-hidden">
        <div className="px-6 py-5 border-b border-[#E8EDF3] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-[15px] font-bold text-[#182230]">Ringkasan transaksi</h2>
            <p className="text-xs text-[#778397] mt-0.5">
              Filter berdasarkan rentang tanggal dan metode pembayaran
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-9 px-3 rounded-xl border border-[#E8EDF3] bg-[#F8FAFC] text-xs font-semibold text-[#182230]"
              aria-label="Tanggal mulai"
            />
            <span className="text-xs text-[#9AA4B2]">s/d</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-9 px-3 rounded-xl border border-[#E8EDF3] bg-[#F8FAFC] text-xs font-semibold text-[#182230]"
              aria-label="Tanggal akhir"
            />

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F6F8FB] border border-[#E8EDF3]">
              {(
                [
                  { key: "ALL", label: "Semua" },
                  { key: "CASH", label: "Tunai" },
                  { key: "QRIS", label: "QRIS" },
                  { key: "DEBIT", label: "Debit" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setMethodFilter(tab.key)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    methodFilter === tab.key
                      ? "bg-white text-[#182230] shadow-2xs"
                      : "text-[#778397]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E8EDF3] text-[11px] font-bold tracking-wider text-[#9AA4B2] uppercase">
                <th className="px-6 py-3.5">No. Nota</th>
                <th className="px-6 py-3.5">Kasir</th>
                <th className="px-6 py-3.5">Total Item</th>
                <th className="px-6 py-3.5">Total Bayar</th>
                <th className="px-6 py-3.5">Metode</th>
                <th className="px-6 py-3.5">Waktu</th>
                <th className="px-6 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F3F7] text-[13px]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-[#778397]">
                    Memuat laporan transaksi...
                  </td>
                </tr>
              ) : filteredSales.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <p className="text-sm font-bold text-[#182230]">
                      Belum ada transaksi penjualan
                    </p>
                    <p className="text-xs text-[#778397] mt-1">
                      Transaksi yang diselesaikan di Kasir / POS akan otomatis muncul di sini.
                    </p>
                    <Link
                      href="/kasir"
                      className="mt-4 inline-flex h-9 px-4 rounded-xl bg-[#16845B] text-white text-xs font-bold items-center"
                    >
                      Buka Kasir / POS
                    </Link>
                  </td>
                </tr>
              ) : (
                filteredSales.map((trx) => (
                  <tr key={trx.id} className="hover:bg-[#FAFBFD] transition">
                    <td className="px-6 py-4 font-bold text-[#182230]">
                      {trx.invoiceNumber}
                    </td>
                    <td className="px-6 py-4 text-[#4B5563]">{trx.cashierName}</td>
                    <td className="px-6 py-4 text-[#4B5563]">
                      {trx.items.reduce((a, b) => a + b.quantity, 0)} item
                    </td>
                    <td className="px-6 py-4 font-bold text-[#182230]">
                      {formatRupiah(trx.totalAmount)}
                    </td>
                    <td className="px-6 py-4">
                      <span className="px-2.5 py-1 rounded-full bg-[#F1F5F9] text-[#475569] text-[11px] font-bold">
                        {trx.paymentMethod}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-xs text-[#778397]">
                      {new Date(trx.createdAt).toLocaleString("id-ID", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedSale(trx)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#16845B] hover:underline"
                      >
                        Lihat detail <ChevronRight size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Riwayat Laporan Resmi & Audit Trail */}
      <div className="bg-white rounded-2xl border border-[#E8EDF3] shadow-2xs overflow-hidden">
        <div className="px-6 py-5 border-b border-[#E8EDF3] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold text-[#182230]">
              Riwayat Laporan Resmi &amp; Audit Trail
            </h2>
            <p className="text-xs text-[#778397] mt-0.5">
              Stempel otomatis tanggal, jam, urutan laporan ke-n, pembuat (sesi), dan pihak peminta.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#16845B] bg-[#E8F7EF] px-3 py-1.5 rounded-full self-start sm:self-auto">
            By Request hari ini: {Math.max(0, nextRequestNumber - 1)} laporan
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E8EDF3] text-[11px] font-bold tracking-wider text-[#9AA4B2] uppercase">
                <th className="px-6 py-3.5">Jenis &amp; Nomor</th>
                <th className="px-6 py-3.5">Stempel Tanggal &amp; Jam</th>
                <th className="px-6 py-3.5">Oleh (Otomatis)</th>
                <th className="px-6 py-3.5">Request Oleh</th>
                <th className="px-6 py-3.5">Ringkasan</th>
                <th className="px-6 py-3.5 text-right">Unduh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F3F7] text-[13px]">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-[#778397]">
                    Belum ada laporan resmi yang dicatat. Gunakan tombol{" "}
                    <strong>Tutup Hari (Akhir Hari)</strong> atau{" "}
                    <strong>Laporan By Request</strong> di atas.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAFBFD] transition">
                    <td className="px-6 py-4">
                      {log.type === "END_OF_DAY" ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E8F7EF] text-[#16845B] text-[11px] font-bold">
                          Akhir Hari
                        </span>
                      ) : (
                        <div className="flex flex-col gap-0.5">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAF1FF] text-[#477CCE] text-[11px] font-bold w-fit">
                            By Request • Laporan ke-{log.reportNumber ?? 1}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 text-xs text-[#182230] font-medium">
                      {new Date(log.reportDate).toLocaleString("id-ID", {
                        dateStyle: "medium",
                        timeStyle: "medium",
                      })}
                    </td>
                    <td className="px-6 py-4 font-semibold text-[#182230]">
                      {log.generatedBy?.name || "Operator"}
                    </td>
                    <td className="px-6 py-4 text-[#4B5563]">
                      {log.type === "BY_REQUEST" ? log.requestedBy || "-" : "—"}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-bold text-[#182230]">
                        {formatRupiah(log.totalRevenue)}
                      </div>
                      <div className="text-[11px] text-[#778397]">
                        {log.totalTrx} trx • {log.totalItemsSold} item
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleExportStampedCSV(log)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#16845B] hover:underline"
                      >
                        <Download size={14} /> CSV
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Laporan Resmi (Akhir Hari / By Request) */}
      {reportModalType && (
        <div className="fixed inset-0 z-50 bg-[#182230]/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E8EDF3]">
            <div className="flex items-center justify-between pb-3 border-b border-[#E8EDF3] mb-4">
              <div>
                <h3 className="text-base font-bold text-[#182230]">
                  {reportModalType === "END_OF_DAY"
                    ? "Buat Laporan Akhir Hari"
                    : "Buat Laporan By Request"}
                </h3>
                <p className="text-xs text-[#778397]">
                  {reportModalType === "END_OF_DAY"
                    ? "Penutupan hari dengan stempel tanggal, jam, dan nama kasir otomatis."
                    : `Otomatis tercatat sebagai Laporan ke-${nextRequestNumber} hari ini.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportModalType(null)}
                className="p-1 text-[#778397] hover:text-[#182230]"
              >
                <X size={18} />
              </button>
            </div>

            {reportError && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-[#FEECEE] text-xs font-semibold text-[#D6453D]">
                {reportError}
              </div>
            )}

            <form onSubmit={handleSubmitOfficialReport} className="space-y-4">
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E8EDF3] p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#778397] inline-flex items-center gap-1">
                    <Clock size={13} /> Stempel Waktu
                  </span>
                  <span className="font-bold text-[#182230]">
                    {new Date().toLocaleString("id-ID", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                </div>
                {reportModalType === "BY_REQUEST" && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#778397]">Nomor Laporan</span>
                    <span className="font-bold text-[#477CCE]">
                      Laporan ke-{nextRequestNumber}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="flex items-center justify-between text-xs font-bold text-[#182230] mb-1">
                  <span>
                    Oleh ({reportModalType === "END_OF_DAY" ? "Nama Kasir" : "Operator / Kasir"})
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#16845B] bg-[#E8F7EF] px-2 py-0.5 rounded-full">
                    <Lock size={10} /> Otomatis dari sesi
                  </span>
                </label>
                <input
                  type="text"
                  readOnly
                  value={currentOperator?.name || "Memuat sesi..."}
                  className="w-full h-10 px-3 rounded-xl border border-[#E8EDF3] bg-[#F1F5F9] text-sm font-semibold text-[#475569] cursor-not-allowed"
                />
              </div>

              {reportModalType === "BY_REQUEST" && (
                <div>
                  <label className="block text-xs font-bold text-[#182230] mb-1">
                    Request Oleh *
                  </label>
                  <input
                    type="text"
                    required
                    value={requestedByInput}
                    onChange={(e) => setRequestedByInput(e.target.value)}
                    placeholder="Contoh: Mas Syarif (Pemilik) / Auditor"
                    className="w-full h-10 px-3 rounded-xl border border-[#E8EDF3] bg-[#F8FAFC] text-sm focus:bg-white focus:border-[#16845B] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#182230] mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={reportNotesInput}
                  onChange={(e) => setReportNotesInput(e.target.value)}
                  placeholder="Contoh: Tutup kasir shift sore / cek omzet harian"
                  className="w-full h-10 px-3 rounded-xl border border-[#E8EDF3] bg-[#F8FAFC] text-sm focus:bg-white focus:border-[#16845B] focus:outline-none"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setReportModalType(null)}
                  className="flex-1 h-10 rounded-xl border border-[#E8EDF3] text-xs font-bold text-[#637083]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingReport}
                  className="flex-1 h-10 rounded-xl bg-[#16845B] hover:bg-[#116E4B] disabled:opacity-50 text-white text-xs font-bold"
                >
                  {submittingReport ? "Menyimpan..." : "Stempel & Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detail Struk */}
      {selectedSale && (
        <div className="fixed inset-0 z-50 bg-[#182230]/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-[#E8EDF3] space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E8EDF3]">
              <div>
                <h3 className="text-base font-bold text-[#182230]">Rincian Nota</h3>
                <p className="text-xs text-[#778397]">{selectedSale.invoiceNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSale(null)}
                className="p-1 text-[#778397] hover:text-[#182230]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#778397]">Kasir</span>
                <span className="font-bold text-[#182230]">{selectedSale.cashierName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#778397]">Metode</span>
                <span className="font-bold text-[#16845B]">{selectedSale.paymentMethod}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#778397]">Waktu</span>
                <span className="text-[#182230]">
                  {new Date(selectedSale.createdAt).toLocaleString("id-ID")}
                </span>
              </div>
            </div>

            <div className="border-t border-b border-[#E8EDF3] py-3 space-y-2 text-xs">
              {selectedSale.items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`} className="flex justify-between">
                  <div>
                    <p className="font-semibold text-[#182230]">{item.name}</p>
                    <p className="text-[11px] text-[#778397]">
                      {item.quantity} x {formatRupiah(item.price)}
                    </p>
                  </div>
                  <span className="font-bold text-[#182230]">
                    {formatRupiah(item.subtotal)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex justify-between items-center font-extrabold text-sm">
              <span>Total Bayar</span>
              <span className="text-[#16845B]">{formatRupiah(selectedSale.totalAmount)}</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="h-10 rounded-xl border border-[#E8EDF3] text-xs font-bold text-[#182230] flex items-center justify-center gap-1"
              >
                <Printer size={14} /> Cetak
              </button>
              <a
                href={buildWhatsAppReceiptUrl({
                  invoiceNumber: selectedSale.invoiceNumber,
                  cashierName: selectedSale.cashierName,
                  paymentMethod: selectedSale.paymentMethod,
                  items: selectedSale.items,
                  totalAmount: selectedSale.totalAmount,
                  paidAmount: selectedSale.paidAmount,
                  changeAmount: selectedSale.changeAmount,
                  createdAt: new Date(selectedSale.createdAt).toLocaleString("id-ID"),
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 rounded-xl bg-[#25D366]/15 text-[#128C7E] text-xs font-bold flex items-center justify-center gap-1"
              >
                <MessageCircle size={14} /> WA
              </a>
              <button
                type="button"
                onClick={() => setSelectedSale(null)}
                className="h-10 rounded-xl bg-[#16845B] text-white text-xs font-bold"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
