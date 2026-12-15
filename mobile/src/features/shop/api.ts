import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  cartSchema,
  categorySchema,
  orderPageSchema,
  orderSchema,
  productPageSchema,
  productSchema,
  type Cart,
  type ShopOrder,
} from '@/features/shop/schemas';
import { apiRequest, apiText } from '@/lib/api';
import { useSignedIn } from '@/stores/session';

export * from '@/features/shop/schemas';

/** Products per page in the catalogue; one page of orders is plenty for a person. */
const PRODUCT_PAGE_SIZE = 50;
const ORDER_PAGE_SIZE = 50;

// Everything under 'shop', so a finished payment (usePayment) refreshes cart and orders together.
export const shopKeys = {
  all: ['shop'] as const,
  categories: ['shop', 'categories'] as const,
  products: (filter: ProductFilter) => ['shop', 'products', filter] as const,
  product: (id: string) => ['shop', 'product', id] as const,
  cart: ['shop', 'cart'] as const,
  orders: ['shop', 'orders'] as const,
  order: (id: string) => ['shop', 'orders', id] as const,
};

export interface ProductFilter {
  category?: string | undefined;
  q?: string | undefined;
  featured?: boolean | undefined;
}

export function useShopCategories() {
  return useQuery({
    queryKey: shopKeys.categories,
    queryFn: ({ signal }) =>
      apiRequest('/shop/categories', z.array(categorySchema), { auth: 'optional', signal }),
    meta: { persist: true },
  });
}

export function useProducts(filter: ProductFilter) {
  const params = new URLSearchParams({ pageSize: String(PRODUCT_PAGE_SIZE) });
  if (filter.category) params.set('category', filter.category);
  if (filter.q) params.set('q', filter.q);
  if (filter.featured) params.set('featured', 'true');
  return useQuery({
    queryKey: shopKeys.products(filter),
    queryFn: ({ signal }) =>
      apiRequest(`/shop/products?${params.toString()}`, productPageSchema, {
        auth: 'optional',
        signal,
      }),
    select: (page) => page.items,
  });
}

export function useProduct(id: string) {
  return useQuery({
    queryKey: shopKeys.product(id),
    queryFn: ({ signal }) =>
      apiRequest(`/shop/products/${id}`, productSchema, { auth: 'optional', signal }),
  });
}

export function useCart() {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: shopKeys.cart,
    queryFn: ({ signal }) => apiRequest('/me/cart', cartSchema, { signal }),
    enabled: signedIn,
    // Prices and stock move; ask again whenever the cart is shown.
    staleTime: 0,
  });
}

function useSetCart() {
  const queryClient = useQueryClient();
  return (cart: Cart) => queryClient.setQueryData(shopKeys.cart, cart);
}

export function useAddToCart() {
  const setCart = useSetCart();
  return useMutation({
    mutationFn: ({ productId, quantity }: { productId: string; quantity: number }) =>
      apiRequest('/me/cart/items', cartSchema, { method: 'POST', body: { productId, quantity } }),
    onSuccess: setCart,
  });
}

export function useUpdateCartItem() {
  const setCart = useSetCart();
  return useMutation({
    mutationFn: ({ productId, quantity }: { productId: string; quantity: number }) =>
      quantity <= 0
        ? apiRequest(`/me/cart/items/${productId}`, cartSchema, { method: 'DELETE' })
        : apiRequest(`/me/cart/items/${productId}`, cartSchema, {
            method: 'PUT',
            body: { quantity },
          }),
    onSuccess: setCart,
  });
}

function useAfterOrderChange() {
  const queryClient = useQueryClient();
  return (order: ShopOrder) => {
    queryClient.setQueryData(shopKeys.order(order.id), order);
    return queryClient.invalidateQueries({ queryKey: shopKeys.orders });
  };
}

/** Creates an unpaid order from the cart; the API prices it and holds it for a while. */
export function useCreateOrder() {
  const afterChange = useAfterOrderChange();
  return useMutation({
    mutationFn: (request: { addressId: string; notes: string | null }) =>
      apiRequest('/orders', orderSchema, { method: 'POST', body: request }),
    onSuccess: afterChange,
  });
}

export function useMyOrders() {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: shopKeys.orders,
    queryFn: ({ signal }) =>
      apiRequest(`/me/orders?pageSize=${String(ORDER_PAGE_SIZE)}`, orderPageSchema, { signal }),
    select: (page) => page.items,
    enabled: signedIn,
  });
}

export function useOrder(id: string) {
  return useQuery({
    queryKey: shopKeys.order(id),
    queryFn: ({ signal }) => apiRequest(`/me/orders/${id}`, orderSchema, { signal }),
  });
}

export function useCancelOrder(id: string) {
  const afterChange = useAfterOrderChange();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason: string | null) =>
      apiRequest(`/me/orders/${id}/cancel`, orderSchema, { method: 'POST', body: { reason } }),
    onSuccess: async (order) => {
      await afterChange(order);
      // Stock went back; product pages may show it again.
      await queryClient.invalidateQueries({ queryKey: ['shop', 'product'] });
    },
  });
}

/** The tax invoice of a paid order, as an HTML page. */
export function fetchInvoiceHtml(orderId: string): Promise<string> {
  return apiText(`/me/orders/${orderId}/invoice`, 'text/html');
}
