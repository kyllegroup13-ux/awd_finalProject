<?php

use App\Http\Controllers\Owner\CashierManagementController;
use App\Http\Controllers\Owner\CategoryManagementController;
use App\Http\Controllers\Owner\InventoryManagementController;
use App\Http\Controllers\Owner\ProductManagementController;
use App\Http\Controllers\Owner\SalesAnalyticsController;
use App\Http\Controllers\Owner\SalesRecordController;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Sale;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

/*
|--------------------------------------------------------------------------
| M3 Dry Goods Web Routes
|--------------------------------------------------------------------------
*/

Route::get('/', function () {
    if (! Auth::check()) {
        return redirect()->route('login');
    }

    return match (Auth::user()->role) {
        'owner' => redirect()->route('dashboard'),
        'cashier' => redirect()->route('cashier.pos'),
        default => redirect()->route('login'),
    };
});

// Owner Dashboard

// Owner Dashboard
Route::middleware(['auth', 'owner'])->group(function () {
    Route::get('/dashboard', function () {
        $completedSales = Sale::query()
            ->where('status', 'completed');

        $todaySales = (clone $completedSales)
            ->whereDate('created_at', today())
            ->sum('total_amount');

        $recentSales = (clone $completedSales)
            ->with('cashier:id,name')
            ->latest()
            ->take(5)
            ->get();

        $lowStockQuery = ProductVariant::query()
            ->whereHas('product', fn ($query) => $query->notArchived())
            ->whereColumn('stock_quantity', '<=', 'reorder_level');

        return Inertia::render('dashboard', [
            'todaySales' => $todaySales,
            'totalProducts' => Product::notArchived()->count(),
            'lowStockCount' => (clone $lowStockQuery)->count(),
            'recentSales' => $recentSales,
            'lowStockVariants' => (clone $lowStockQuery)
                ->with('product:id,name')
                ->orderBy('stock_quantity')
                ->take(8)
                ->get(),
        ]);
    })->name('dashboard');

    Route::get(
        '/owner/cashiers',
        [CashierManagementController::class, 'index']
    )->name('owner.cashiers.index');

    Route::post(
        '/owner/cashiers',
        [CashierManagementController::class, 'store']
    )->name('owner.cashiers.store');

    Route::patch(
        '/owner/cashiers/{cashier}/status',
        [CashierManagementController::class, 'updateStatus']
    )->name('owner.cashiers.update-status');

    Route::patch(
        '/owner/cashiers/{cashier}/password',
        [CashierManagementController::class, 'updatePassword']
    )->name('owner.cashiers.update-password');

    Route::get(
        '/owner/sales',
        [SalesRecordController::class, 'index']
    )->name('owner.sales.index');

    Route::get(
        '/owner/sales-analytics/summary',
        [SalesAnalyticsController::class, 'summary']
    )->name('owner.sales-analytics.summary');

    Route::get(
        '/owner/sales-analytics/trends',
        [SalesAnalyticsController::class, 'trends']
    )->name('owner.sales-analytics.trends');

    Route::get(
        '/owner/sales-analytics/transactions',
        [SalesAnalyticsController::class, 'transactions']
    )->name('owner.sales-analytics.transactions');

    Route::get(
        '/owner/sales-analytics/products',
        [SalesAnalyticsController::class, 'products']
    )->name('owner.sales-analytics.products');

    Route::get('/owner/reports', function () {
        return Inertia::render('owner/reports');
    })->name('owner.reports');

    Route::get('/owner/manage/products', function (Request $request) {
        $showArchived = $request->query('archived') === '1';
        $filters = [
            'search' => (string) $request->query('search', ''),
            'category' => (string) $request->query('category', ''),
            'size' => (string) $request->query('size', ''),
        ];

        $products = Product::query()
            ->where('is_archived', $showArchived)
            ->with(['category', 'variants'])
            ->when($filters['search'], function ($query, $search) {
                $query->where(function ($q) use ($search) {
                    $q->where('name', 'like', "%{$search}%")
                        ->orWhereHas('variants', function ($variants) use ($search) {
                            $variants->where('sku', 'like', "%{$search}%");
                        });
                });
            })
            ->when($filters['category'], function ($query, $category) {
                $query->where('category_id', $category);
            })
            ->when($filters['size'], function ($query, $size) {
                $query->whereHas('variants', function ($variants) use ($size) {
                    $variants->where('size', $size);
                });
            })
            ->latest()
            ->paginate(12)
            ->withQueryString();

        return Inertia::render('owner/products', [
            'products' => $products,
            'categories' => Category::orderBy('name')->get(),
            'filters' => $filters,
            'archived' => $showArchived,
            'archivedCount' => Product::where('is_archived', true)->count(),
        ]);
    })->name('owner.products.index');

    Route::post(
        '/owner/products',
        [ProductManagementController::class, 'store']
    )->name('owner.products.store');

    Route::patch(
        '/owner/products/{product}',
        [ProductManagementController::class, 'update']
    )->name('owner.products.update');

    Route::delete(
        '/owner/products/{product}',
        [ProductManagementController::class, 'destroy']
    )->name('owner.products.destroy');

    Route::patch(
        '/owner/products/{product}/restore',
        [ProductManagementController::class, 'restore']
    )->name('owner.products.restore');

    Route::patch(
        '/owner/product-variants/{variant}',
        [ProductManagementController::class, 'updateVariant']
    )->name('owner.product-variants.update');

    Route::get('/owner/manage/inventory', function (Request $request) {
        $filters = [
            'search' => (string) $request->query('search', ''),
            'category' => (string) $request->query('category', ''),
            'size' => (string) $request->query('size', ''),
            'status' => (string) $request->query('status', ''),
        ];

        $base = ProductVariant::query()
            ->whereHas('product', fn ($query) => $query->notArchived());
        $counts = [
            'total' => (clone $base)->count(),
            'inStock' => (clone $base)
                ->where('stock_quantity', '>', 0)
                ->whereColumn('stock_quantity', '>', 'reorder_level')->count(),
            'lowStock' => (clone $base)
                ->where('stock_quantity', '>', 0)
                ->whereColumn('stock_quantity', '<=', 'reorder_level')->count(),
            'outOfStock' => (clone $base)->where('stock_quantity', 0)->count(),
        ];

        $variants = (clone $base)
            ->with(['product.category'])
            ->when($filters['search'], function ($query, $value) {
                $query->where(function ($q) use ($value) {
                    $q->where('sku', 'like', "%{$value}%")
                        ->orWhereHas('product', function ($p) use ($value) {
                            $p->where('name', 'like', "%{$value}%");
                        });
                });
            })
            ->when($filters['category'], function ($query, $id) {
                $query->whereHas('product', fn ($p) => $p->where('category_id', $id));
            })
            ->when($filters['size'], fn ($query, $size) => $query->where('size', $size))
            ->when($filters['status'] === 'in', function ($query) {
                $query->where('stock_quantity', '>', 0)
                    ->whereColumn('stock_quantity', '>', 'reorder_level');
            })
            ->when($filters['status'] === 'low', function ($query) {
                $query->where('stock_quantity', '>', 0)
                    ->whereColumn('stock_quantity', '<=', 'reorder_level');
            })
            ->when($filters['status'] === 'out', fn ($query) => $query->where('stock_quantity', 0))
            ->latest('id')
            ->paginate(10)
            ->withQueryString();

        return Inertia::render('owner/inventory', [
            'variants' => $variants,
            'categories' => Category::orderBy('name')->get(['id', 'name']),
            'sizes' => (clone $base)->distinct()->orderBy('size')->pluck('size'),
            'counts' => $counts,
            'filters' => $filters,
        ]);
    })->name('owner.inventory.index');

    Route::post(
        '/owner/inventory/{variant}/restock',
        [InventoryManagementController::class, 'restock']
    )->name('owner.inventory.restock');

    Route::patch(
        '/owner/inventory/{variant}/adjust',
        [InventoryManagementController::class, 'adjust']
    )->name('owner.inventory.adjust');

    Route::get(
        '/owner/inventory/history',
        [InventoryManagementController::class, 'history']
    )->name('owner.inventory.history');

    Route::get(
        '/owner/categories',
        [CategoryManagementController::class, 'index']
    )->name('owner.categories.index');

    Route::post(
        '/owner/categories',
        [CategoryManagementController::class, 'store']
    )->name('owner.categories.store');

    Route::patch(
        '/owner/categories/{category}',
        [CategoryManagementController::class, 'update']
    )->name('owner.categories.update');

    Route::post(
        '/owner/products/{product}/variants',
        [ProductManagementController::class, 'storeVariant']
    )->name('owner.products.variants.store');
});

// Cashier workspace
Route::middleware(['auth', 'cashier'])->group(function () {
    Route::get('/cashier/pos', function () {
        return Inertia::render('cashier/pos');
    })->name('cashier.pos');

    Route::get('/cashier/sales', function () {
        return Inertia::render('cashier/sales');
    })->name('cashier.sales');

    Route::get('/cashier/sales-history', function () {
        return Inertia::render('cashier/sales-history');
    })->name('cashier.sales-history');
});

Route::get('/session-diagnostic', function (Request $request) {
    return response()->json([
        'session_driver' => config('session.driver'),
        'secure_cookie' => config('session.secure'),
        'same_site' => config('session.same_site'),
        'http_only' => config('session.http_only'),
        'session_available' => $request->hasSession(),
        'session_started' => $request->session()->isStarted(),
        'session_table' => config('session.table'),
    ]);
});

Route::get('/cookie-diagnostic', function () {
    return response(
        '{"message":"Raw cookie header test"}',
        200,
        [
            'Content-Type' => 'application/json',
            'Set-Cookie' => 'cookie_probe=working; Max-Age=300; Path=/; Secure; HttpOnly; SameSite=Lax',
            'Cache-Control' => 'no-store',
        ]
    );
});

Route::get('/database-diagnostic', function () {

    abort_unless(
        Auth::check() &&
        Auth::user()->role === 'owner',
        403
    );

    try {
        $connection = DB::connection();

        // Verify the actual production server
        $server = $connection->selectOne(
            'SELECT DATABASE() AS database_name,
                    @@hostname AS hostname,
                    @@port AS port,
                    VERSION() AS version'
        );

        // Inspect all primary ID columns
        $idColumns = $connection->select(
            "SELECT
                TABLE_NAME,
                COLUMN_NAME,
                COLUMN_TYPE,
                COLUMN_KEY,
                EXTRA
             FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE()
             AND COLUMN_NAME = 'id'
             ORDER BY TABLE_NAME"
        );

        // Inspect inventory transaction table definition
        $inventoryTable = $connection->selectOne(
            'SHOW CREATE TABLE inventory_transactions'
        );

        // Check TiDB AUTO_INCREMENT configuration
        $autoIncSetting = $connection->select(
            "SHOW VARIABLES LIKE 'tidb_allow_remove_auto_inc'"
        );

        return response()->json([
            'status' => 'Connected',
            'server' => $server,
            'id_columns' => $idColumns,
            'inventory_transactions_definition' => (array) $inventoryTable,
            'auto_increment_setting' => $autoIncSetting,
        ]);

    } catch (Throwable $e) {

        report($e);

        return response()->json([
            'status' => 'Diagnostic failed',
        ], 503);
    }

})->middleware('auth');

// Authentication and account settings
require __DIR__.'/settings.php';
require __DIR__.'/auth.php';
