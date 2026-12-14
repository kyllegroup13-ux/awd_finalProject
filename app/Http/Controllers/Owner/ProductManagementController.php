<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\InventoryTransaction;
use App\Models\Product;
use App\Models\ProductVariant;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ProductManagementController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $imageRules = $request->hasFile('image')
            ? ['nullable', 'file', 'image', 'mimes:jpeg,png,jpg,webp', 'max:2048']
            : ['nullable', 'string', 'max:255'];

        $validated = $request->validate([
            'category_id' => [
                'required',
                'integer',
                Rule::exists('categories', 'id'),
            ],
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'image' => $imageRules,
            'status' => ['sometimes', Rule::in(['Active', 'Inactive'])],

            'variants' => ['required', 'array', 'min:1'],
            'variants.*.sku' => [
                'required',
                'string',
                'max:255',
                'distinct',
                Rule::unique('product_variants', 'sku'),
            ],
            'variants.*.size' => ['required', 'string', 'max:255'],
            'variants.*.color' => ['required', 'string', 'max:255'],
            'variants.*.price' => ['required', 'numeric', 'min:0', 'max:99999999.99'],
            'variants.*.cost_price' => [
                'required',
                'numeric',
                'min:0',
                'max:99999999.99',
                'decimal:0,2',
            ],
            'variants.*.stock_quantity' => [
                'required',
                'integer',
                'min:0',
                'max:2147483647',
            ],
            'variants.*.reorder_level' => [
                'sometimes',
                'integer',
                'min:0',
                'max:2147483647',
            ],
        ]);

        $imageUrl = null;

        if ($request->hasFile('image')) {
            $storedImage = $request->file('image')->store('products', 'public');
            $imageUrl = $storedImage ? '/storage/'.$storedImage : null;
        } elseif (filled($request->input('image'))) {
            $imageUrl = $request->input('image');
        }

        $product = DB::transaction(function () use ($validated, $request, $imageUrl) {
            $product = Product::create([
                'category_id' => $validated['category_id'],
                'name' => $validated['name'],
                'description' => $validated['description'] ?? null,
                'image' => $imageUrl,
                'status' => $validated['status'] ?? 'Active',
            ]);

            foreach ($validated['variants'] as $variantData) {
                $variant = $product->variants()->create([
                    'sku' => $variantData['sku'],
                    'size' => $variantData['size'],
                    'color' => $variantData['color'],
                    'price' => $variantData['price'],
                    'cost_price' => $variantData['cost_price'],
                    'stock_quantity' => $variantData['stock_quantity'],
                    'reorder_level' => $variantData['reorder_level'] ?? 5,
                ]);

                if ($variant->stock_quantity > 0) {
                    InventoryTransaction::create([
                        'product_variant_id' => $variant->id,
                        'user_id' => $request->user()->id,
                        'transaction_type' => 'restock',
                        'quantity' => $variant->stock_quantity,
                        'previous_stock' => 0,
                        'new_stock' => $variant->stock_quantity,
                        'remarks' => 'Initial stock upon product creation',
                    ]);
                }
            }

            return $product->load(['category', 'variants']);
        });

        return response()->json([
            'message' => 'Product created successfully.',
            'product' => $product,
        ], 201);
    }

    public function update(Request $request, Product $product): JsonResponse
    {
        $imageRules = $request->hasFile('image')
            ? ['sometimes', 'nullable', 'file', 'image', 'mimes:jpeg,png,jpg,webp', 'max:2048']
            : ['sometimes', 'nullable', 'string', 'max:255'];

        $validated = $request->validate([
            'category_id' => [
                'sometimes',
                'required',
                'integer',
                Rule::exists('categories', 'id'),
            ],
            'name' => [
                'sometimes',
                'required',
                'string',
                'max:255',
            ],
            'description' => [
                'sometimes',
                'nullable',
                'string',
            ],
            'image' => $imageRules,
            'status' => [
                'sometimes',
                'required',
                Rule::in(['Active', 'Inactive']),
            ],
        ]);

        if ($request->hasFile('image')) {
            $storedImage = $request->file('image')->store('products', 'public');
            $validated['image'] = $storedImage ? '/storage/'.$storedImage : $product->image;
        } elseif ($request->filled('image')) {
            $validated['image'] = $request->input('image');
        }

        $product->update($validated);

        return response()->json([
            'message' => 'Product updated successfully.',
            'product' => $product->fresh(['category', 'variants']),
        ]);
    }

    public function destroy(Product $product): JsonResponse
    {
        $product->update(['is_archived' => true]);

        return response()->json([
            'message' => 'Product archived successfully.',
        ]);
    }

    public function restore(Product $product): JsonResponse
    {
        $product->update(['is_archived' => false]);

        return response()->json([
            'message' => 'Product restored successfully.',
        ]);
    }

    public function updateVariant(
        Request $request,
        ProductVariant $variant
    ): JsonResponse {
        $validated = $request->validate([
            'sku' => [
                'sometimes',
                'required',
                'string',
                'max:255',
                Rule::unique('product_variants', 'sku')
                    ->ignore($variant->id),
            ],
            'size' => [
                'sometimes',
                'required',
                'string',
                'max:255',
            ],
            'color' => [
                'sometimes',
                'required',
                'string',
                'max:255',
            ],
            'price' => [
                'sometimes',
                'required',
                'numeric',
                'min:0',
                'max:99999999.99',
            ],
            'reorder_level' => [
                'sometimes',
                'required',
                'integer',
                'min:0',
                'max:2147483647',
            ],
            'cost_price' => [
                'sometimes',
                'required',
                'numeric',
                'min:0',
                'max:99999999.99',
                'decimal:0,2',
            ],
        ]);

        $variant->update($validated);

        return response()->json([
            'message' => 'Product variant updated successfully.',
            'variant' => $variant->fresh(),
        ]);
    }

    public function storeVariant(
        Request $request,
        Product $product
    ): JsonResponse {
        $validated = $request->validate([
            'sku' => [
                'required',
                'string',
                'max:255',
                Rule::unique('product_variants', 'sku'),
            ],
            'size' => ['required', 'string', 'max:255'],
            'color' => ['required', 'string', 'max:255'],
            'price' => [
                'required',
                'numeric',
                'min:0',
                'max:99999999.99',
            ],
            'stock_quantity' => [
                'required',
                'integer',
                'min:0',
                'max:2147483647',
            ],
            'reorder_level' => [
                'sometimes',
                'integer',
                'min:0',
                'max:2147483647',
            ],
            'cost_price' => [
                'required',
                'numeric',
                'min:0',
                'decimal:0,2',
            ],
        ]);

        $result = DB::transaction(function () use (
            $request,
            $product,
            $validated
        ) {
            $variant = $product->variants()->create([
                'sku' => $validated['sku'],
                'size' => $validated['size'],
                'color' => $validated['color'],
                'price' => $validated['price'],
                'cost_price' => $validated['cost_price'],
                'stock_quantity' => $validated['stock_quantity'],
                'reorder_level' => $validated['reorder_level'] ?? 5,
            ]);

            $transaction = null;

            if ($variant->stock_quantity > 0) {
                $transaction = InventoryTransaction::create([
                    'product_variant_id' => $variant->id,
                    'user_id' => $request->user()->id,
                    'transaction_type' => 'restock',
                    'quantity' => $variant->stock_quantity,
                    'previous_stock' => 0,
                    'new_stock' => $variant->stock_quantity,
                    'remarks' => 'Initial stock for new product variant',
                ]);
            }

            return [
                'variant' => $variant,
                'transaction' => $transaction,
            ];
        });

        return response()->json([
            'message' => 'Product variant created successfully.',
            'variant' => $result['variant'],
            'transaction' => $result['transaction'],
        ], 201);
    }
}
