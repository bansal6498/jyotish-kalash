import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { CategoriesEditor } from '@/features/shop/CategoriesEditor';
import { OrdersBoard } from '@/features/shop/OrdersBoard';
import { ProductsTable } from '@/features/shop/ProductsTable';

const TABS = ['orders', 'products', 'categories'] as const;
type Tab = (typeof TABS)[number];

const TAB_LABEL: Record<Tab, ParseKeys> = {
  orders: 'shop.tabs.orders',
  products: 'shop.tabs.products',
  categories: 'shop.tabs.categories',
};

function isTab(value: string | null): value is Tab {
  return (TABS as readonly (string | null)[]).includes(value);
}

export function ShopPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const tab: Tab = isTab(tabParam) ? tabParam : 'orders';

  return (
    <>
      <PageHeader title={t('shop.title')} description={t('shop.description')} />
      <nav
        aria-label={t('shop.title')}
        className="mb-4 flex flex-wrap gap-1 border-b pb-2 print:hidden"
      >
        {TABS.map((value) => (
          <Button
            key={value}
            variant={value === tab ? 'secondary' : 'ghost'}
            size="sm"
            aria-current={value === tab ? 'page' : undefined}
            onClick={() => {
              setParams({ tab: value });
            }}
          >
            {t(TAB_LABEL[value])}
          </Button>
        ))}
      </nav>
      {tab === 'orders' && <OrdersBoard />}
      {tab === 'products' && <ProductsTable />}
      {tab === 'categories' && <CategoriesEditor />}
    </>
  );
}
