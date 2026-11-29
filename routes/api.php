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

    // Inspect headers before Laravel sends the response.
    $internalHeaders = [
        'content_type' => $response->headers->get('Content-Type'),
        'x_diagnostic_test' => $response->headers->get('X-Diagnostic-Test'),
        'cache_control' => $response->headers->get('Cache-Control'),
        'set_cookie_present' => isset(
            $response->headers->all()['set-cookie']
        ),
    ];

    // Add the internal inspection results to the JSON body.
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
