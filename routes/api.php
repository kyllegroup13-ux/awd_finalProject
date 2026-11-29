<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\CashierSaleController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\Api\PosProductController;

/*
|--------------------------------------------------------------------------
| M3 Dry Goods API Routes
|--------------------------------------------------------------------------
| Cashier endpoints require authentication and the cashier role.
*/



Route::get('/header-diagnostic', function () {

    $response = response()->json([
        'message' => 'API header diagnostic successful',
    ])
        ->header(
            'Set-Cookie',
            'api_probe=working; Max-Age=300; Path=/; Secure; HttpOnly; SameSite=Lax'
        )
        ->header(
            'X-Diagnostic-Test',
            'Laravel-API-Working'
        )
        ->header(
            'Cache-Control',
            'no-store'
        );

    // Check whether PHP has already sent HTTP headers.
    $headersSentFile = null;
    $headersSentLine = null;

    $headersAlreadySent = headers_sent(
        $headersSentFile,
        $headersSentLine
    );

    // Inspect Laravel and PHP response information.
    $internalHeaders = [
        'content_type' => $response->headers->get('Content-Type'),
        'x_diagnostic_test' => $response->headers->get('X-Diagnostic-Test'),
        'cache_control' => $response->headers->get('Cache-Control'),

        'set_cookie_present' => isset(
            $response->headers->all()['set-cookie']
        ),

        'php_headers_already_sent' => $headersAlreadySent,
        'headers_sent_file' => $headersSentFile,
        'headers_sent_line' => $headersSentLine,
        'output_buffer_level' => ob_get_level(),
        'output_buffer_length' => ob_get_length(),
    ];

    $response->setData([
        'message' => 'API header diagnostic successful',
        'internal_headers' => $internalHeaders,
    ]);

    return $response;
});



Route::middleware(['auth:sanctum', 'cashier'])
    ->prefix('cashier')
    ->group(function () {

        // Get cashier's sales history
        Route::get('/sales', [
            CashierSaleController::class,
            'index'
        ]);

        // Process Cash or GCash checkout
        Route::post('/checkout', [
            CashierSaleController::class,
            'store'
        ]);

        // View individual transaction
        Route::get('/sales/{sale}', [
            CashierSaleController::class,
            'show'
        ]);

        Route::get('/products', [
            PosProductController::class,
            'index'
        ]);
    });

Route::middleware(['auth:sanctum', 'active'])->get('/products', [
    ProductController::class,
    'index',
]);
