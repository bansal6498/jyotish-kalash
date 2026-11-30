# 1.9 — Shop: catalogue, cart, orders

## Goal
Users buy gemstones, Rudraksha/malas, yantras and puja essentials, pay with Razorpay and track delivery. Admin manages products, stock and orders.

## Inputs (confirm before coding)
Categories, shipping charges (flat / free above amount), delivery partner (manual tracking number for Phase 1), GST rates per category, return/cancellation policy, COD (recommended: not in Phase 1).

## Scope
1. **Entities**
   - `Category` (NameEn/Hi, Slug, ImageUrl, SortOrder, IsActive)
   - `Product` (CategoryId, NameEn/Hi, DescriptionEn/Hi, BenefitsEn/Hi, Sku, PricePaise, MrpPaise, GstRatePercent, HsnCode?, Stock, WeightGrams, IsCertified, CertificateInfo, IsActive, SortOrder)
   - `ProductImage` (ProductId, Url, SortOrder); optional `ProductVariant` (e.g. carat/size) if confirmed
   - `Cart` / `CartItem` (server-side cart per user)
   - `Order` (OrderNumber, UserId, AddressSnapshotJson, SubtotalPaise, ShippingPaise, TaxPaise, TotalPaise, Status, PaymentId, TrackingNumber, Courier, Notes, timestamps per status)
   - `OrderItem` (ProductId, NameSnapshot, PricePaise, Quantity, GstRatePercent)
   - Status flow: `PendingPayment → Paid → Packed → Shipped → Delivered`, or `Cancelled` / `Refunded`.
2. **Rules**
   - Prices, tax and shipping computed on the server. Stock checked at checkout and **reduced only on payment capture** (inside a transaction); oversell is prevented.
   - Unpaid orders expire after 30 min.
   - User may cancel before `Packed` → automatic full refund.
   - Invoice number and a simple PDF/HTML invoice with GST breakup on payment.
3. **API**
   - `GET /shop/categories`, `GET /shop/products?category=&q=&page=`, `GET /shop/products/{id}`
   - Cart: `GET/POST/PUT/DELETE /me/cart/items`
   - `POST /orders` (addressId) → order + payment; `GET /me/orders`, `GET /me/orders/{id}`, `POST /me/orders/{id}/cancel`, `GET /me/orders/{id}/invoice`
   - Admin: CRUD categories and products with image upload and reorder; stock adjust with reason; orders list/filters; status changes with tracking details; cancel + refund.
4. **Mobile**: shop home (categories, featured), product list with search, product detail (image gallery, benefits, certificate info), cart, checkout with saved/default address (quick state/city search), payment, order success, my orders with status timeline and tracking, invoice download.
5. **Admin**: products table with stock warnings, product editor (both languages), orders board by status, order detail with packing slip print.
6. **Notifications**: order paid, shipped (with tracking), delivered, cancelled/refunded.
7. **Tests**: price/tax/shipping calculation, stock race on last item, order expiry, cancel + refund.

## Acceptance criteria
- [ ] Full purchase with Razorpay test payment; stock decreases; invoice available.
- [ ] Two users buying the last item: only one succeeds, the other is refunded or blocked before paying.
- [ ] Admin status changes notify the user and show in the app timeline.
- [ ] All product content shows in Hindi and English.

## Prompt
```
Read CLAUDE.md and docs/build/09-shop.md. Confirm the shop inputs with me first.
Implement sub-phase 1.9 on branch feature/1.9-shop, reusing the payment service from 1.7
(add a ShopOrder purpose handler). Finish with the report from CLAUDE.md §7 and update PROGRESS.md.
```
