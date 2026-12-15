import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api';

export interface AppSettings {
  supportPhone: string | null;
  supportEmail: string | null;
  supportWhatsApp: string | null;
  playStoreUrl: string | null;
  websiteUrl: string | null;
  privacyPolicyUrl: string | null;
  termsUrl: string | null;
  maintenanceEnabled: boolean;
  maintenanceMessageEn: string | null;
  maintenanceMessageHi: string | null;
  minAppVersion: string | null;
  invoiceLegalName: string | null;
  invoiceAddress: string | null;
  gstin: string | null;
  /** Shop shipping charge per order, paise. */
  shopShippingPaise: number;
  /** Shop subtotal (paise) from which shipping is free. */
  shopFreeShippingFromPaise: number;
}

const settingsKey = ['settings'] as const;

export function useSettings() {
  return useQuery({
    queryKey: settingsKey,
    queryFn: ({ signal }) => apiRequest<AppSettings>('/admin/settings', { signal }),
  });
}

export function useUpdateSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (settings: AppSettings) =>
      apiRequest<AppSettings>('/admin/settings', { method: 'PUT', body: settings }),
    onSuccess: (settings) => {
      queryClient.setQueryData(settingsKey, settings);
    },
  });
}
