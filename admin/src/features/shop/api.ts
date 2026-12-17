import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PurposePayment } from '@/features/payments/api';
import { apiRequest } from '@/lib/api';
import { queryString, type PagedResult } from '@/lib/paged';

export type ShopOrderStatus =
  | 'pendingPayment'
  | 'paid'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'expired'
  | 'cancelled'
  | 'refunded';

/** Board columns, in working order. Unpaid and expired orders are hidden by default. */
export const BOARD_STATUSES: readonly ShopOrderStatus[] = [
  'paid',
  'packed',
  'shipped',
  'delivered',
  'refunded',
  'cancelled',
  'pendingPayment',
  'expired',
];

export interface ShopCategory {
  id: string;
  nameEn: string;
  nameHi: string;
  slug: string;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
}

export interface SaveCategoryRequest {
  nameEn: string;
  nameHi: string;
  slug: string;
  imageUrl: string | null;
  isActive: boolean;
}

export interface ShopProduct {
  id: string;
  categoryId: string;
  nameEn: string;
  nameHi: string;
  descriptionEn: string | null;
  descriptionHi: string | null;
  benefitsEn: string | null;
  benefitsHi: string | null;
  sku: string;
  pricePaise: number;
  mrpPaise: number;
  gstRatePercent: number;
  hsnCode: string | null;
  stock: number;
  isLowStock: boolean;
  weightGrams: number;
  isCertified: boolean;
  certificateInfo: string | null;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
  images: string[];
}

export interface SaveProductRequest {
  categoryId: string;
  nameEn: string;
  nameHi: string;
  descriptionEn: string | null;
  descriptionHi: string | null;
  benefitsEn: string | null;
  benefitsHi: string | null;
  sku: string;
  pricePaise: number;
  mrpPaise: number;
  gstRatePercent: number;
  hsnCode: string | null;
  weightGrams: number;
  isCertified: boolean;
  certificateInfo: string | null;
  isFeatured: boolean;
  isActive: boolean;
  images: string[];
  /** Used only when creating. */
  initialStock: number;
}

export interface AddressSnapshot {
  name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  landmark: string | null;
}

export interface ShopOrderItem {
  productId: string;
  nameEn: string;
  nameHi: string;
  sku: string;
  imageUrl: string | null;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
  gstRatePercent: number;
  taxPaise: number;
}

export interface ShopOrder {
  id: string;
  orderNumber: string;
  status: ShopOrderStatus;
  items: ShopOrderItem[];
  subtotalPaise: number;
  shippingPaise: number;
  taxPaise: number;
  totalPaise: number;
  address: AddressSnapshot | null;
  notes: string | null;
  courier: string | null;
  trackingNumber: string | null;
  cancelReason: string | null;
  canCancel: boolean;
  canPay: boolean;
  expiresAt: string | null;
  invoiceNumber: string | null;
  timeline: { status: ShopOrderStatus; at: string }[];
  payment: PurposePayment | null;
  createdAt: string;
}

export interface AdminOrder {
  order: ShopOrder;
  userId: string;
  userName: string | null;
  userPhone: string | null;
  nextStatuses: ShopOrderStatus[];
}

export interface AdminOrderListItem {
  id: string;
  orderNumber: string;
  status: ShopOrderStatus;
  userId: string;
  userName: string | null;
  city: string | null;
  itemCount: number;
  totalPaise: number;
  createdAt: string;
  paidAt: string | null;
}

export const SHOP_PAGE_SIZE = 50;

const keys = {
  all: ['shop'] as const,
  categories: ['shop', 'categories'] as const,
  products: (filters: ProductFilters) => ['shop', 'products', filters] as const,
  product: (id: string) => ['shop', 'product', id] as const,
  orders: (filters: OrderFilters) => ['shop', 'orders', filters] as const,
  order: (id: string) => ['shop', 'order', id] as const,
};

// ---------- Categories ----------

export function useCategories() {
  return useQuery({
    queryKey: keys.categories,
    queryFn: ({ signal }) => apiRequest<ShopCategory[]>('/admin/shop/categories', { signal }),
  });
}

export function useSaveCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, request }: { id: string | null; request: SaveCategoryRequest }) =>
      id
        ? apiRequest<ShopCategory>(`/admin/shop/categories/${id}`, { method: 'PUT', body: request })
        : apiRequest<ShopCategory>('/admin/shop/categories', { method: 'POST', body: request }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.all }),
  });
}

export function useReorderCategories() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) =>
      apiRequest<undefined>('/admin/shop/categories/order', { method: 'PUT', body: { ids } }),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: keys.categories }),
  });
}

// ---------- Products ----------

export interface ProductFilters {
  categoryId: string;
  search: string;
  lowStock: boolean;
  page: number;
}

export function useProducts(filters: ProductFilters) {
  return useQuery({
    queryKey: keys.products(filters),
    queryFn: ({ signal }) =>
      apiRequest<PagedResult<ShopProduct>>(
        `/admin/shop/products${queryString({
          categoryId: filters.categoryId,
          q: filters.search.trim(),
          lowStock: filters.lowStock ? 'true' : '',
          page: filters.page,
          pageSize: SHOP_PAGE_SIZE,
        })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
  });
}

export function useProduct(id: string | null) {
  return useQuery({
    queryKey: keys.product(id ?? ''),
    queryFn: ({ signal }) =>
      apiRequest<ShopProduct>(`/admin/shop/products/${id ?? ''}`, { signal }),
    enabled: id !== null && id !== 'new',
  });
}

export function useSaveProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, request }: { id: string | null; request: SaveProductRequest }) =>
      id
        ? apiRequest<ShopProduct>(`/admin/shop/products/${id}`, { method: 'PUT', body: request })
        : apiRequest<ShopProduct>('/admin/shop/products', { method: 'POST', body: request }),
    onSuccess: (product) => {
      queryClient.setQueryData(keys.product(product.id), product);
      void queryClient.invalidateQueries({ queryKey: keys.all });
    },
  });
}

export function useReorderProducts() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) =>
      apiRequest<undefined>('/admin/shop/products/order', { method: 'PUT', body: { ids } }),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: keys.all }),
  });
}

export function useSetStock(productId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: { quantity: number; reason?: string }) =>
      apiRequest<ShopProduct>(`/admin/shop/products/${productId}/stock`, {
        method: 'POST',
        body: request,
      }),
    onSuccess: (product) => {
      queryClient.setQueryData(keys.product(product.id), product);
      void queryClient.invalidateQueries({ queryKey: keys.all });
    },
  });
}

// ---------- Orders ----------

export interface OrderFilters {
  status: ShopOrderStatus | '';
  search: string;
  page: number;
}

export function useOrders(filters: OrderFilters) {
  return useQuery({
    queryKey: keys.orders(filters),
    queryFn: ({ signal }) =>
      apiRequest<PagedResult<AdminOrderListItem>>(
        `/admin/shop/orders${queryString({
          status: filters.status,
          q: filters.search.trim(),
          page: filters.page,
          pageSize: SHOP_PAGE_SIZE,
        })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
  });
}

export function useOrder(id: string | null) {
  return useQuery({
    queryKey: keys.order(id ?? ''),
    queryFn: ({ signal }) => apiRequest<AdminOrder>(`/admin/shop/orders/${id ?? ''}`, { signal }),
    enabled: id !== null,
  });
}

export interface StatusChange {
  status: 'packed' | 'shipped' | 'delivered';
  courier?: string;
  trackingNumber?: string;
}

export function useChangeOrderStatus(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: StatusChange) =>
      apiRequest<AdminOrder>(`/admin/shop/orders/${id}/status`, { method: 'POST', body: request }),
    onSuccess: (order) => {
      queryClient.setQueryData(keys.order(id), order);
      void queryClient.invalidateQueries({ queryKey: ['shop', 'orders'] });
    },
  });
}

export function useCancelOrder(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) =>
      apiRequest<AdminOrder>(`/admin/shop/orders/${id}/cancel`, {
        method: 'POST',
        body: { reason },
      }),
    onSuccess: (order) => {
      queryClient.setQueryData(keys.order(id), order);
      void queryClient.invalidateQueries({ queryKey: keys.all });
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
    },
  });
}

/** Rupees text ("5150" or "5150.50") → paise. */
export function toPaise(rupees: string): number {
  return Math.round(Number(rupees) * 100);
}
