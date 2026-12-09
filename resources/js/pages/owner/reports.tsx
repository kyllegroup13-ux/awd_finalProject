import { Head, usePage } from '@inertiajs/react';
import { CalendarDays, ChevronLeft, ChevronRight, Download, ReceiptText, RefreshCw, Search, ShoppingCart, TrendingUp, UserRound, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';

import { OwnerSidebar } from '@/components/owner-sidebar';

type Day = {
    period: string;
    total_revenue: string | number;
    total_gross_income: string | number;
    transaction_count: string | number;
};
type AnalyticsResponse = {
    daily: Day[];
    weekly: Day[];
    monthly: Day[];
};
type ProductStat = {
    product_name: string;
    units_sold: number | string;
    revenue: number | string;
};
type ProductAnalyticsResponse = {
    best_selling_product: ProductStat | null;
    least_selling_product: ProductStat | null;
};
type SummaryResponse = {
    total_profit: number | string;
    eligible_sales_count: number;
    total_completed_sales: number;
};
type TransactionRecord = {
    receipt_number: string;
    created_at: string;
    cashier_name: string | null;
    payment_method: string | null;
    total_amount: string | number;
};
type TransactionPage = {
    data: TransactionRecord[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
};
type PageProps = { auth?: { user?: { name: string } | null } };

const money = (value: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(value);
const compactMoney = (value: number) =>
    value >= 1000000 ? `₱${(value / 1000000).toFixed(1)}m` : value >= 1000 ? `₱${(value / 1000).toFixed(1)}k` : `₱${Math.round(value)}`;
const dateString = (date: Date) =>
    [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
const todayString = () => dateString(new Date());
const daysAgo = (count: number) => {
    const date = new Date();
    date.setDate(date.getDate() - count);
    return dateString(date);
};
const dayLabel = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
const transactionDateTime = (iso: string) =>
    new Date(iso).toLocaleString('en-PH', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
const transactionTableRow = (transaction: TransactionRecord) => [
    transactionDateTime(transaction.created_at),
    transaction.receipt_number,
    transaction.cashier_name ?? '—',
    transaction.payment_method ?? '—',
    money(Number(transaction.total_amount) || 0),
];
const csvCell = (value: string) => {
    const safeValue = /^[\t\r ]*[=+\-@]/.test(value) ? `'${value}` : value;
    return `"${safeValue.replace(/"/g, '""')}"`;
};

async function fetchAllTransactions(from: string, to: string): Promise<TransactionRecord[]> {
    const records: TransactionRecord[] = [];
    let page = 1;
    let lastPage = 1;
    let expectedTotal = 0;

    do {
        const params = new URLSearchParams({ from, to, page: String(page), per_page: '500' });
        const response = await fetch(`/owner/sales-analytics/transactions?${params.toString()}`, {
            credentials: 'same-origin',
            headers: { Accept: 'application/json' },
        });
        if (!response.ok) throw new Error(`Unable to load transaction records for export (${response.status}).`);

        const result = (await response.json()) as TransactionPage;
        if (
            !result ||
            !Array.isArray(result.data) ||
            typeof result.current_page !== 'number' ||
            result.current_page !== page ||
            typeof result.last_page !== 'number' ||
            result.last_page < result.current_page ||
            typeof result.total !== 'number'
        ) {
            throw new Error('Transaction records response is incomplete.');
        }

        records.push(...result.data);
        expectedTotal = result.total;
        lastPage = result.last_page;
        page += 1;
    } while (page <= lastPage);

    if (records.length !== expectedTotal) {
        throw new Error('Unable to load every transaction record for export.');
    }

    return records;
}

type ChartEntry = { label: string; revenue: number; count: number };
function RevenueChart({ entries }: { entries: ChartEntry[] }) {
    const [activeIndex, setActiveIndex] = useState<number | null>(null);
    const width = 900;
    const height = 280;
    const left = 70;
    const right = 20;
    const top = 23;
    const bottom = 49;
    const chartWidth = width - left - right;
    const chartHeight = height - top - bottom;
    const maximum = Math.max(...entries.map((entry) => entry.revenue), 1);
    const positions = entries.map((entry, index) => ({
        x: left + (entries.length === 1 ? chartWidth / 2 : (index / (entries.length - 1)) * chartWidth),
        y: top + chartHeight - (entry.revenue / maximum) * chartHeight,
    }));
    const linePoints = positions.map(({ x, y }) => `${x},${y}`).join(' ');
    const areaPoints =
        positions.length > 0 ? `${positions[0].x},${top + chartHeight} ${linePoints} ${positions[positions.length - 1].x},${top + chartHeight}` : '';

    return (
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Sales revenue and transaction count by reporting period">
            <defs>
                <linearGradient id="report-area-fill" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#7657F6" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#7657F6" stopOpacity="0" />
                </linearGradient>
                <filter id="report-tooltip-shadow" x="-30%" y="-30%" width="160%" height="180%">
                    <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#171324" floodOpacity="0.2" />
                </filter>
            </defs>
            {[0, 0.25, 0.5, 0.75, 1].map((step) => {
                const y = top + chartHeight * (1 - step);
                return (
                    <g key={step}>
                        <line
                            x1={left}
                            y1={y}
                            x2={width - right}
                            y2={y}
                            stroke="#E9EAF0"
                            strokeWidth="1"
                            strokeDasharray={step === 0 ? undefined : '3 5'}
                        />
                        <text x={left - 12} y={y + 4} textAnchor="end" fill="#9AA0AD" fontSize="11">
                            {compactMoney(maximum * step)}
                        </text>
                    </g>
                );
            })}
            <polygon points={areaPoints} fill="url(#report-area-fill)" />
            <polyline points={linePoints} fill="none" stroke="#7657F6" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
            {activeIndex !== null && (
                <line
                    x1={positions[activeIndex].x}
                    y1={top}
                    x2={positions[activeIndex].x}
                    y2={top + chartHeight}
                    stroke="#7657F6"
                    strokeWidth="1"
                    strokeDasharray="3 4"
                    opacity="0.35"
                    pointerEvents="none"
                />
            )}
            {entries.map((entry, index) => {
                const point = positions[index];
                const tooltipWidth = 188;
                const tooltipHeight = 62;
                const tooltipX = Math.min(Math.max(point.x - tooltipWidth / 2, 2), width - tooltipWidth - 2);
                const tooltipBelow = point.y < 86;
                const tooltipY = tooltipBelow ? Math.min(point.y + 16, height - tooltipHeight - 8) : point.y - tooltipHeight - 12;
                const pointerX = Math.min(Math.max(point.x, tooltipX + 12), tooltipX + tooltipWidth - 12);

                return (
                    <g
                        key={`${entry.label}-${index}`}
                        tabIndex={0}
                        role="img"
                        aria-label={`${entry.label}: ${money(entry.revenue)} revenue from ${entry.count} sales`}
                        className="cursor-pointer outline-none"
                        onMouseEnter={() => setActiveIndex(index)}
                        onMouseLeave={() => setActiveIndex(null)}
                        onFocus={() => setActiveIndex(index)}
                        onBlur={() => setActiveIndex(null)}
                    >
                        <circle cx={point.x} cy={point.y} r="12" fill="transparent" />
                        <circle cx={point.x} cy={point.y} r={activeIndex === index ? 8 : 6} fill="white" stroke="#7657F6" strokeWidth="2" />
                        <circle cx={point.x} cy={point.y} r={activeIndex === index ? 4 : 3.5} fill="#7657F6" />
                        {activeIndex === index && (
                            <g pointerEvents="none" filter="url(#report-tooltip-shadow)">
                                <path
                                    d={
                                        tooltipBelow
                                            ? `M ${pointerX - 6} ${tooltipY} L ${pointerX} ${tooltipY - 7} L ${pointerX + 6} ${tooltipY} Z`
                                            : `M ${pointerX - 6} ${tooltipY + tooltipHeight} L ${pointerX} ${tooltipY + tooltipHeight + 7} L ${pointerX + 6} ${tooltipY + tooltipHeight} Z`
                                    }
                                    fill="#211D30"
                                />
                                <rect x={tooltipX} y={tooltipY} width={tooltipWidth} height={tooltipHeight} rx="10" fill="#211D30" stroke="#3A344E" />
                                <circle cx={tooltipX + 15} cy={tooltipY + 17} r="4" fill="#A78BFA" />
                                <text x={tooltipX + 26} y={tooltipY + 20} fill="#C4BDD6" fontSize="10" fontWeight="500">
                                    {entry.label}
                                </text>
                                <text x={tooltipX + 14} y={tooltipY + 43} fill="white" fontSize="14" fontWeight="700">
                                    {money(entry.revenue)}
                                </text>
                                <text x={tooltipX + 14} y={tooltipY + 56} fill="#C4BDD6" fontSize="9">
                                    {entry.count.toLocaleString('en-PH')} {entry.count === 1 ? 'sale' : 'sales'}
                                </text>
                            </g>
                        )}
                        <text x={point.x} y={height - 22} textAnchor="middle" fontSize="11" fill="#737782">
                            {entry.label}
                        </text>
                    </g>
                );
            })}
        </svg>
    );
}

function makeBuckets(days: Day[], from: string, to: string): ChartEntry[] {
    const start = new Date(`${from}T12:00:00`);
    const end = new Date(`${to}T12:00:00`);
    const rangeDays = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
    const bucketType = rangeDays > 70 ? 'month' : rangeDays > 21 ? 'week' : 'day';
    const buckets = new Map<string, ChartEntry>();
    for (const day of days) {
        const date = new Date(`${day.period}T12:00:00`);
        let key = day.period;
        let label = dayLabel(day.period);
        if (bucketType === 'month') {
            key = day.period.slice(0, 7);
            label = date.toLocaleDateString('en-PH', { month: 'short', year: '2-digit' });
        } else if (bucketType === 'week') {
            const monday = new Date(date);
            const weekday = (monday.getDay() + 6) % 7;
            monday.setDate(monday.getDate() - weekday);
            key = dateString(monday);
            label = dayLabel(key);
        }
        const existing = buckets.get(key) ?? { label, revenue: 0, count: 0 };
        existing.revenue += Number(day.total_revenue) || 0;
        existing.count += Number(day.transaction_count) || 0;
        buckets.set(key, existing);
    }
    return [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, entry]) => entry);
}

export default function OwnerReports() {
    const { auth } = usePage().props as unknown as PageProps;
    const [daily, setDaily] = useState<Day[]>([]);
    const [fromInput, setFromInput] = useState(() => daysAgo(29));
    const [toInput, setToInput] = useState(todayString);
    const [range, setRange] = useState(() => ({ from: daysAgo(29), to: todayString() }));
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [productStats, setProductStats] = useState<ProductAnalyticsResponse | null>(null);
    const [productLoading, setProductLoading] = useState(true);
    const [productError, setProductError] = useState('');
    const [profitSummary, setProfitSummary] = useState<SummaryResponse>({
        total_profit: 0,
        eligible_sales_count: 0,
        total_completed_sales: 0,
    });
    const [profitLoading, setProfitLoading] = useState(true);
    const [profitError, setProfitError] = useState('');
    const [transactions, setTransactions] = useState<TransactionPage | null>(null);
    const [transactionsLoading, setTransactionsLoading] = useState(true);
    const [transactionsError, setTransactionsError] = useState('');
    const [transactionPage, setTransactionPage] = useState(1);
    const [csvLoading, setCsvLoading] = useState(false);
    const [csvError, setCsvError] = useState('');
    const [pdfLoading, setPdfLoading] = useState(false);
    const [pdfError, setPdfError] = useState('');
    const [filterError, setFilterError] = useState('');
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setLoading(true);
            setError('');
            try {
                const response = await fetch('/owner/sales-analytics/trends', {
                    credentials: 'same-origin',
                    headers: { Accept: 'application/json' },
                    signal: controller.signal,
                });
                if (!response.ok) throw new Error(`Unable to load report (${response.status}).`);
                const result = (await response.json()) as AnalyticsResponse;
                if (!Array.isArray(result.daily)) throw new Error('Sales report response is missing daily data.');
                if (!controller.signal.aborted) setDaily(result.daily);
            } catch (caught) {
                if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : 'Unable to load sales report.');
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }
        void load();
        return () => controller.abort();
    }, [reloadKey]);

    useEffect(() => {
        const controller = new AbortController();
        async function loadProductStats() {
            setProductLoading(true);
            setProductError('');
            setProductStats(null);
            try {
                const params = new URLSearchParams({ from: range.from, to: range.to });
                const response = await fetch(`/owner/sales-analytics/products?${params.toString()}`, {
                    credentials: 'same-origin',
                    headers: { Accept: 'application/json' },
                    signal: controller.signal,
                });
                if (!response.ok) throw new Error(`Unable to load product sales (${response.status}).`);
                const result = (await response.json()) as ProductAnalyticsResponse;
                if (
                    !result ||
                    typeof result !== 'object' ||
                    !('best_selling_product' in result) ||
                    !('least_selling_product' in result)
                ) {
                    throw new Error('Product sales response is incomplete.');
                }
                if (!controller.signal.aborted) setProductStats(result);
            } catch (caught) {
                if (!controller.signal.aborted) {
                    setProductError(caught instanceof Error ? caught.message : 'Unable to load product sales.');
                }
            } finally {
                if (!controller.signal.aborted) setProductLoading(false);
            }
        }
        void loadProductStats();
        return () => controller.abort();
    }, [range, reloadKey]);

    useEffect(() => {
        const controller = new AbortController();
        async function loadProfitSummary() {
            setProfitLoading(true);
            setProfitError('');
            try {
                const params = new URLSearchParams({ from: range.from, to: range.to });
                const response = await fetch(`/owner/sales-analytics/summary?${params.toString()}`, {
                    credentials: 'same-origin',
                    headers: { Accept: 'application/json' },
                    signal: controller.signal,
                });
                if (!response.ok) throw new Error(`Unable to load profit summary (${response.status}).`);
                const result = (await response.json()) as SummaryResponse;
                if (!controller.signal.aborted) setProfitSummary(result);
            } catch (caught) {
                if (!controller.signal.aborted) {
                    setProfitError(caught instanceof Error ? caught.message : 'Unable to load profit summary.');
                }
            } finally {
                if (!controller.signal.aborted) setProfitLoading(false);
            }
        }
        void loadProfitSummary();
        return () => controller.abort();
    }, [range, reloadKey]);

    useEffect(() => {
        const controller = new AbortController();
        async function loadTransactions() {
            setTransactionsLoading(true);
            setTransactionsError('');
            try {
                const params = new URLSearchParams({
                    from: range.from,
                    to: range.to,
                    page: String(transactionPage),
                });
                const response = await fetch(`/owner/sales-analytics/transactions?${params.toString()}`, {
                    credentials: 'same-origin',
                    headers: { Accept: 'application/json' },
                    signal: controller.signal,
                });
                if (!response.ok) throw new Error(`Unable to load transaction records (${response.status}).`);
                const result = (await response.json()) as TransactionPage;
                if (
                    !result ||
                    !Array.isArray(result.data) ||
                    typeof result.current_page !== 'number' ||
                    typeof result.last_page !== 'number' ||
                    typeof result.per_page !== 'number' ||
                    typeof result.total !== 'number'
                ) {
                    throw new Error('Transaction records response is incomplete.');
                }
                if (!controller.signal.aborted) setTransactions(result);
            } catch (caught) {
                if (!controller.signal.aborted) {
                    setTransactionsError(caught instanceof Error ? caught.message : 'Unable to load transaction records.');
                }
            } finally {
                if (!controller.signal.aborted) setTransactionsLoading(false);
            }
        }
        void loadTransactions();
        return () => controller.abort();
    }, [range, reloadKey, transactionPage]);

    const filtered = useMemo(() => daily.filter((item) => item.period >= range.from && item.period <= range.to), [daily, range]);
    const totalRevenue = filtered.reduce((sum, item) => sum + (Number(item.total_revenue) || 0), 0);
    const grossIncome = filtered.reduce((sum, item) => sum + (Number(item.total_gross_income) || 0), 0);
    const totalTransactions = filtered.reduce((sum, item) => sum + (Number(item.transaction_count) || 0), 0);
    const averageSale = totalTransactions > 0 ? totalRevenue / totalTransactions : 0;
    const chart = useMemo(() => makeBuckets(filtered, range.from, range.to), [filtered, range]);
    const reportSummaryRows = [
        ['Total revenue', money(totalRevenue)],
        ['Gross income', money(grossIncome)],
        ['Average sale', money(averageSale)],
        ['Estimated gross profit', money(Number(profitSummary.total_profit) || 0)],
        ['Sales with recorded costs', `${profitSummary.eligible_sales_count} of ${profitSummary.total_completed_sales}`],
        [
            'Best-selling product',
            productStats?.best_selling_product
                ? `${productStats.best_selling_product.product_name} (${Number(productStats.best_selling_product.units_sold).toLocaleString('en-PH')} units, ${money(Number(productStats.best_selling_product.revenue) || 0)})`
                : 'None',
        ],
        [
            'Least-selling product',
            productStats?.least_selling_product
                ? `${productStats.least_selling_product.product_name} (${Number(productStats.least_selling_product.units_sold).toLocaleString('en-PH')} units, ${money(Number(productStats.least_selling_product.revenue) || 0)})`
                : 'None',
        ],
    ];
    const trendRows = chart.length > 0
        ? chart.map((entry) => [entry.label, String(entry.count), money(entry.revenue)])
        : [['No sales in this date range', '—', '—']];

    function applyFilter(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!fromInput || !toInput) {
            setFilterError('Select both a From and a To date.');
        } else if (fromInput > toInput) {
            setFilterError('The To date must be the same as or later than the From date.');
        } else {
            setFilterError('');
            setTransactionPage(1);
            setRange({ from: fromInput, to: toInput });
        }
    }

    async function exportCsv() {
        setCsvLoading(true);
        setCsvError('');
        try {
            const exportTransactions = await fetchAllTransactions(range.from, range.to);
            const dailyRows = filtered.length > 0
                ? filtered.map((day) => [
                    day.period,
                    Number(day.transaction_count).toLocaleString('en-PH'),
                    money(Number(day.total_revenue) || 0),
                    money(Number(day.total_gross_income) || 0),
                ])
                : [['No sales in this date range', '', '', '']];
            const transactionRows = exportTransactions.length > 0
                ? exportTransactions.map(transactionTableRow)
                : [['No completed transactions in this date range', '', '', '', '']];
            const rows = [
                ['M3 Dry Goods Sales Report'],
                ['Date range', '', range.from, '', range.to],
                ['Generated at', '', new Date().toLocaleString('en-PH')],
                [],
                [],
                ['Report Summary'],
                ['Metric', '', 'Value'],
                ...reportSummaryRows.map(([metric, value]) => [metric, '', value]),
                [],
                [],
                ['Revenue Trend Data'],
                ['Period', 'Transactions', 'Revenue (PHP)'],
                ...trendRows,
                [],
                [],
                ['Daily Sales Data'],
                ['Date', 'Transactions', 'Revenue (PHP)', 'Gross (PHP)'],
                ...dailyRows,
                [],
                [],
                ['Transaction Records', `${exportTransactions.length} completed transactions`],
                ['Date/time', 'Receipt', 'Cashier', 'Payment', 'Total (PHP)'],
                ...transactionRows,
            ];
            const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
            const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' }));
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = `m3-sales-report-${range.from}-to-${range.to}.csv`;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            URL.revokeObjectURL(url);
        } catch (caught) {
            setCsvError(caught instanceof Error ? caught.message : 'Unable to generate the sales report CSV.');
        } finally {
            setCsvLoading(false);
        }
    }

    async function exportPdf() {
        setPdfLoading(true);
        setPdfError('');
        try {
            const exportTransactions = await fetchAllTransactions(range.from, range.to);
            const expectedTotal = exportTransactions.length;

            const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
            const document = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
            const pageWidth = document.internal.pageSize.getWidth();
            const margin = 14;
            document.setFont('helvetica', 'bold');
            document.setFontSize(18);
            document.setTextColor(25, 25, 28);
            document.text('Sales Report', margin, 17);
            document.setFont('helvetica', 'normal');
            document.setFontSize(10);
            document.setTextColor(95, 95, 105);
            document.text(`Date range: ${range.from} to ${range.to}`, margin, 24);
            document.text(
                `Generated: ${new Date().toLocaleString('en-PH')}`,
                pageWidth - margin,
                24,
                { align: 'right' },
            );
            autoTable(document, {
                startY: 30,
                head: [['Report summary', 'Value']],
                body: reportSummaryRows,
                theme: 'striped',
                styles: { fontSize: 9, cellPadding: 2.5 },
                headStyles: { fillColor: [98, 93, 255] },
                margin: { left: margin, right: margin },
            });

            document.addPage();
            document.setFont('helvetica', 'bold');
            document.setFontSize(15);
            document.setTextColor(25, 25, 28);
            document.text('Revenue Trend Data', margin, 17);
            autoTable(document, {
                startY: 23,
                head: [['Period', 'Completed transactions', 'Revenue']],
                body: trendRows,
                theme: 'striped',
                styles: { fontSize: 9, cellPadding: 2.5 },
                headStyles: { fillColor: [98, 93, 255] },
                margin: { left: margin, right: margin },
            });

            document.addPage();
            document.setFont('helvetica', 'bold');
            document.setFontSize(15);
            document.setTextColor(25, 25, 28);
            document.text(`Transaction Records (${expectedTotal})`, margin, 17);
            autoTable(document, {
                startY: 23,
                head: [['Date & time', 'Receipt', 'Cashier', 'Payment method', 'Total']],
                body: exportTransactions.length > 0
                    ? exportTransactions.map(transactionTableRow)
                    : [['No completed transactions in this date range', '', '', '', '']],
                theme: 'striped',
                styles: { fontSize: 8, cellPadding: 2 },
                headStyles: { fillColor: [98, 93, 255] },
                columnStyles: { 4: { halign: 'right' } },
                margin: { left: margin, right: margin },
            });

            const pageCount = document.getNumberOfPages();
            for (let currentPage = 1; currentPage <= pageCount; currentPage += 1) {
                document.setPage(currentPage);
                document.setFont('helvetica', 'normal');
                document.setFontSize(8);
                document.setTextColor(120, 120, 128);
                document.text(
                    `Page ${currentPage} of ${pageCount}`,
                    pageWidth - margin,
                    document.internal.pageSize.getHeight() - 7,
                    { align: 'right' },
                );
            }

            document.save(`m3-sales-report-${range.from}-to-${range.to}.pdf`);
        } catch (caught) {
            setPdfError(caught instanceof Error ? caught.message : 'Unable to generate the sales report PDF.');
        } finally {
            setPdfLoading(false);
        }
    }

    return (
        <>
            <Head title="Sales Reports | M3 Dry Goods" />
            <div className="min-h-screen bg-[#F5F6F8] text-[#19191C] md:flex">
                <OwnerSidebar />

                <div className="min-w-0 flex-1">
                    <header className="flex min-h-[76px] items-center justify-between border-b border-gray-200/80 bg-white px-5 sm:px-8">
                        <div className="flex items-center gap-3">
                            <div className="hidden size-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 sm:flex">
                                <TrendingUp className="size-5" />
                            </div>
                            <div>
                                <h1 className="text-lg leading-tight font-extrabold">Sales Reports</h1>
                                <p className="text-xs text-gray-500">Analyze revenue and completed transactions</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <span className="hidden text-sm font-semibold text-gray-700 sm:inline">{auth?.user?.name ?? 'Owner'}</span>
                            <div className="flex size-10 items-center justify-center rounded-full bg-[#19191C] text-white">
                                <UserRound className="size-5" />
                            </div>
                        </div>
                    </header>

                    <main className="mx-auto max-w-[1500px] space-y-6 p-4 sm:p-6 lg:p-8">
                        <section className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                            <div>
                                <p className="mb-1 text-xs font-semibold tracking-[0.16em] text-violet-600 uppercase">Analytics</p>
                                <h2 className="text-2xl font-bold tracking-tight text-[#19191C] sm:text-3xl">Sales performance</h2>
                                <p className="mt-2 text-sm text-gray-500">Track revenue and transaction activity for a date range.</p>
                            </div>
                            <div className="flex flex-wrap gap-2 self-start sm:self-auto">
                                <button
                                    type="button"
                                    onClick={exportCsv}
                                    disabled={csvLoading || loading || !!error || productLoading || !!productError || profitLoading || !!profitError || filtered.length === 0}
                                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <Download className="size-4 text-violet-600" />
                                    {csvLoading ? 'Generating CSV...' : 'Export CSV'}
                                </button>
                                <button
                                    type="button"
                                    onClick={exportPdf}
                                    disabled={pdfLoading || loading || !!error || productLoading || !!productError || profitLoading || !!profitError}
                                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-violet-200 transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <Download className="size-4" />
                                    {pdfLoading ? 'Generating PDF...' : 'Export PDF'}
                                </button>
                            </div>
                        </section>

                        {csvError && (
                            <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                                <span>{csvError}</span>
                                <button
                                    type="button"
                                    onClick={() => setCsvError('')}
                                    aria-label="Dismiss CSV export error"
                                    className="rounded-lg px-2 py-1 font-semibold hover:bg-red-100"
                                >
                                    Dismiss
                                </button>
                            </div>
                        )}

                        {pdfError && (
                            <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                                <span>{pdfError}</span>
                                <button
                                    type="button"
                                    onClick={() => setPdfError('')}
                                    aria-label="Dismiss PDF export error"
                                    className="rounded-lg px-2 py-1 font-semibold hover:bg-red-100"
                                >
                                    Dismiss
                                </button>
                            </div>
                        )}

                        <section className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm shadow-gray-200/40">
                            <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-4 sm:px-5">
                                <span className="flex size-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                                    <CalendarDays className="size-5" />
                                </span>
                                <div>
                                    <h3 className="text-base font-bold text-[#19191C]">Report date range</h3>
                                    <p className="mt-0.5 text-xs text-gray-500">Choose dates to update the report summary and chart.</p>
                                </div>
                            </div>
                            <form
                                onSubmit={applyFilter}
                                className="grid gap-3 p-4 sm:grid-cols-[minmax(180px,1fr)_minmax(180px,1fr)_auto] sm:items-end sm:p-5"
                            >
                                <label className="flex flex-col gap-1.5 text-xs font-semibold text-gray-600">
                                    From date
                                    <input
                                        type="date"
                                        value={fromInput}
                                        onChange={(event) => setFromInput(event.target.value)}
                                        className="h-11 rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-medium text-[#202023] transition outline-none focus:border-violet-500 focus:bg-white focus:ring-4 focus:ring-violet-500/10"
                                    />
                                </label>
                                <label className="flex flex-col gap-1.5 text-xs font-semibold text-gray-600">
                                    To date
                                    <input
                                        type="date"
                                        value={toInput}
                                        onChange={(event) => setToInput(event.target.value)}
                                        className="h-11 rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-medium text-[#202023] transition outline-none focus:border-violet-500 focus:bg-white focus:ring-4 focus:ring-violet-500/10"
                                    />
                                </label>
                                <button
                                    type="submit"
                                    className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#625DFF] px-6 text-sm font-semibold text-white shadow-sm shadow-violet-200 transition hover:bg-indigo-600"
                                >
                                    <Search className="size-4" />
                                    Apply dates
                                </button>
                            </form>
                            {filterError && (
                                <p role="alert" className="mx-4 mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:mx-5">
                                    {filterError}
                                </p>
                            )}
                        </section>

                        {error && (
                            <div
                                role="alert"
                                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                            >
                                <span>{error}</span>
                                <button
                                    type="button"
                                    onClick={() => setReloadKey((key) => key + 1)}
                                    className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 font-semibold text-red-700 shadow-sm transition hover:bg-red-100"
                                >
                                    <RefreshCw className="size-4" />
                                    Retry
                                </button>
                            </div>
                        )}

                        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                            {[
                                {
                                    label: 'Total revenue',
                                    value: money(totalRevenue),
                                    icon: Wallet,
                                    style: 'bg-emerald-50 text-emerald-600',
                                    note: 'Completed sales in this range',
                                },
                                {
                                    label: 'Gross Income',
                                    value: money(grossIncome),
                                    icon: Wallet,
                                    style: 'bg-violet-50 text-violet-600',
                                    note: 'Sales subtotal before discounts',
                                },
                                {
                                    label: 'Average sale',
                                    value: money(averageSale),
                                    icon: TrendingUp,
                                    style: 'bg-blue-50 text-blue-600',
                                    note: 'Revenue per transaction',
                                },
                                {
                                    label: 'Estimated Gross Profit',
                                    value: money(Number(profitSummary.total_profit) || 0),
                                    icon: Wallet,
                                    style: 'bg-emerald-50 text-emerald-600',
                                    note: profitError
                                        ? profitError
                                        : `${profitSummary.eligible_sales_count} of ${profitSummary.total_completed_sales} completed sales have recorded costs. Based on estimated purchase costs.`,
                                },
                            ].map((card) => {
                                const Icon = card.icon;
                                return (
                                    <article
                                        key={card.label}
                                        className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm shadow-gray-200/40"
                                    >
                                        <div className="flex items-start justify-between">
                                            <div>
                                                <p className="text-sm font-medium text-gray-500">{card.label}</p>
                                                <p className="mt-3 text-2xl font-bold tracking-tight text-[#19191C] sm:text-3xl">{card.value}</p>
                                            </div>
                                            <span className={`flex size-11 items-center justify-center rounded-xl ${card.style}`}>
                                                <Icon className="size-5" />
                                            </span>
                                        </div>
                                        <p className="mt-5 border-t border-gray-100 pt-4 text-xs text-gray-500">{card.note}</p>
                                    </article>
                                );
                            })}
                        </section>

                        <section className="grid gap-4 sm:grid-cols-2">
                            {[
                                {
                                    label: 'Best-selling product',
                                    product: productStats?.best_selling_product ?? null,
                                    style: 'bg-emerald-50 text-emerald-600',
                                },
                                {
                                    label: 'Least-selling product',
                                    product: productStats?.least_selling_product ?? null,
                                    style: 'bg-amber-50 text-amber-600',
                                },
                            ].map((card) => (
                                <article
                                    key={card.label}
                                    className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm shadow-gray-200/40"
                                >
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="min-w-0">
                                            <p className="text-sm font-medium text-gray-500">{card.label}</p>
                                            {productLoading ? (
                                                <p className="mt-3 text-sm text-gray-500">Loading product sales...</p>
                                            ) : card.product ? (
                                                <>
                                                    <p className="mt-3 truncate text-xl font-bold tracking-tight text-[#19191C]">
                                                        {card.product.product_name}
                                                    </p>
                                                    <p className="mt-2 text-sm text-gray-600">
                                                        {Number(card.product.units_sold).toLocaleString('en-PH')} units sold
                                                    </p>
                                                </>
                                            ) : (
                                                <p className="mt-3 text-sm text-gray-500">No product sales in this date range</p>
                                            )}
                                        </div>
                                        <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${card.style}`}>
                                            <ShoppingCart className="size-5" />
                                        </span>
                                    </div>
                                    <p className="mt-5 border-t border-gray-100 pt-4 text-xs text-gray-500">
                                        {card.product && !productLoading ? `Product revenue: ${money(Number(card.product.revenue) || 0)}` : 'Based on completed sales'}
                                    </p>
                                </article>
                            ))}
                        </section>
                        {productError && (
                            <div
                                role="alert"
                                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                            >
                                <span>{productError}</span>
                                <button
                                    type="button"
                                    onClick={() => setReloadKey((key) => key + 1)}
                                    className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 font-semibold text-red-700 shadow-sm transition hover:bg-red-100"
                                >
                                    <RefreshCw className="size-4" />
                                    Retry
                                </button>
                            </div>
                        )}

                        <section className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm shadow-gray-200/40 sm:p-6">
                            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-base font-bold text-[#19191C]">Revenue over time</h2>
                                    <p className="mt-1 text-xs text-gray-500">
                                        Completed sales grouped by day, week, or month based on the selected range.
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 rounded-full bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700">
                                    <span className="h-0.5 w-4 rounded-full bg-violet-500" />
                                    Revenue (PHP)
                                </div>
                            </div>
                            {loading ? (
                                <div className="flex h-[285px] items-center justify-center gap-3 text-sm text-gray-500">
                                    <span className="size-5 animate-spin rounded-full border-2 border-violet-200 border-t-violet-600" />
                                    Loading report...
                                </div>
                            ) : chart.length > 0 ? (
                                <div className="overflow-x-auto">
                                    <div className="min-w-[700px]">
                                        <RevenueChart entries={chart} />
                                    </div>
                                </div>
                            ) : (
                                <div className="flex h-[285px] flex-col items-center justify-center gap-2 rounded-xl bg-gray-50 text-center">
                                    <span className="flex size-12 items-center justify-center rounded-2xl bg-white text-gray-300 shadow-sm">
                                        <CalendarDays className="size-6" />
                                    </span>
                                    <p className="text-sm font-semibold text-gray-700">No sales in this date range</p>
                                    <p className="text-xs text-gray-500">Try selecting a different period.</p>
                                </div>
                            )}
                        </section>
                        <section className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm shadow-gray-200/40">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-4 sm:px-5">
                                <div className="flex items-center gap-3">
                                    <span className="flex size-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                                        <ReceiptText className="size-5" />
                                    </span>
                                    <div>
                                        <h2 className="text-base font-bold text-[#19191C]">Transaction records</h2>
                                        <p className="mt-0.5 text-xs text-gray-500">
                                            Completed sales from {dayLabel(range.from)} to {dayLabel(range.to)}
                                        </p>
                                    </div>
                                </div>
                                <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                                    Completed only
                                </span>
                            </div>
                            {transactionsError ? (
                                <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm text-red-700">
                                    <span>{transactionsError}</span>
                                    <button
                                        type="button"
                                        onClick={() => setReloadKey((key) => key + 1)}
                                        className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-semibold transition hover:bg-red-100"
                                    >
                                        <RefreshCw className="size-4" />
                                        Retry
                                    </button>
                                </div>
                            ) : transactionsLoading ? (
                                <div className="flex min-h-40 items-center justify-center gap-3 text-sm text-gray-500">
                                    <span className="size-5 animate-spin rounded-full border-2 border-violet-200 border-t-violet-600" />
                                    Loading transaction records...
                                </div>
                            ) : transactions && transactions.data.length > 0 ? (
                                <>
                                    <div className="overflow-x-auto">
                                        <table className="w-full min-w-[720px] text-left text-sm">
                                            <thead className="bg-gray-50 text-xs font-semibold tracking-wide text-gray-500 uppercase">
                                                <tr>
                                                    <th scope="col" className="px-5 py-3">Date &amp; time</th>
                                                    <th scope="col" className="px-5 py-3">Receipt</th>
                                                    <th scope="col" className="px-5 py-3">Cashier</th>
                                                    <th scope="col" className="px-5 py-3">Payment method</th>
                                                    <th scope="col" className="px-5 py-3 text-right">Total</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100">
                                                {transactions.data.map((transaction) => (
                                                    <tr key={transaction.receipt_number} className="transition hover:bg-violet-50/40">
                                                        <td className="whitespace-nowrap px-5 py-4 text-gray-600">
                                                            {transactionDateTime(transaction.created_at)}
                                                        </td>
                                                        <td className="whitespace-nowrap px-5 py-4 font-semibold text-[#19191C]">
                                                            {transaction.receipt_number}
                                                        </td>
                                                        <td className="whitespace-nowrap px-5 py-4 text-gray-600">
                                                            {transaction.cashier_name ?? '—'}
                                                        </td>
                                                        <td className="whitespace-nowrap px-5 py-4 text-gray-600">
                                                            {transaction.payment_method ?? '—'}
                                                        </td>
                                                        <td className="whitespace-nowrap px-5 py-4 text-right font-bold text-[#19191C]">
                                                            {money(Number(transaction.total_amount) || 0)}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 sm:px-5">
                                        <p className="text-xs text-gray-500">
                                            Showing {(transactions.current_page - 1) * transactions.per_page + 1}–
                                            {Math.min(transactions.current_page * transactions.per_page, transactions.total)} of{' '}
                                            {transactions.total.toLocaleString()} transactions
                                        </p>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setTransactionPage((page) => page - 1)}
                                                disabled={transactionsLoading || transactions.current_page <= 1}
                                                aria-label="Previous transaction page"
                                                className="flex size-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                                            >
                                                <ChevronLeft className="size-4" />
                                            </button>
                                            <span className="text-xs font-medium text-gray-600">
                                                Page {transactions.current_page} of {transactions.last_page}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setTransactionPage((page) => page + 1)}
                                                disabled={transactionsLoading || transactions.current_page >= transactions.last_page}
                                                aria-label="Next transaction page"
                                                className="flex size-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                                            >
                                                <ChevronRight className="size-4" />
                                            </button>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <div className="flex min-h-40 flex-col items-center justify-center gap-2 px-5 text-center">
                                    <span className="flex size-11 items-center justify-center rounded-xl bg-gray-50 text-gray-400">
                                        <ReceiptText className="size-5" />
                                    </span>
                                    <p className="text-sm font-semibold text-gray-700">No completed transactions in this date range</p>
                                    <p className="text-xs text-gray-500">Try selecting a different period.</p>
                                </div>
                            )}
                        </section>
                        <p className="flex items-start gap-2 text-xs leading-5 text-gray-500">
                            <CalendarDays className="mt-0.5 size-4 shrink-0" />
                            Report includes completed sales only. Summary cards use the selected date range. CSV export contains daily aggregated
                            figures, not individual receipts.
                        </p>
                    </main>
                </div>
            </div>
        </>
    );
}
