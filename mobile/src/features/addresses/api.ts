import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { apiRequest } from '@/lib/api';

export const MAX_ADDRESSES = 20;

export const addressSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string(),
  line1: z.string(),
  line2: z.string().nullable(),
  city: z.string(),
  state: z.string(),
  pincode: z.string(),
  landmark: z.string().nullable(),
  isDefault: z.boolean(),
});
export type Address = z.infer<typeof addressSchema>;

export interface AddressRequest {
  name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  landmark: string | null;
  isDefault: boolean;
}

export const addressKeys = { all: ['addresses'] as const };

export function useAddresses() {
  return useQuery({
    queryKey: addressKeys.all,
    queryFn: ({ signal }) => apiRequest('/me/addresses', z.array(addressSchema), { signal }),
    meta: { persist: true },
  });
}

export function useSaveAddress(id: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: AddressRequest) =>
      apiRequest(id ? `/me/addresses/${id}` : '/me/addresses', addressSchema, {
        method: id ? 'PUT' : 'POST',
        body: request,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: addressKeys.all }),
  });
}

export function useDeleteAddress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest(`/me/addresses/${id}`, null, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: addressKeys.all }),
  });
}

export function toRequest(address: Address, isDefault = address.isDefault): AddressRequest {
  const { name, phone, line1, line2, city, state, pincode, landmark } = address;
  return { name, phone, line1, line2, city, state, pincode, landmark, isDefault };
}
