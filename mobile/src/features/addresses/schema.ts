import { z } from 'zod';
import type { Address, AddressRequest } from '@/features/addresses/api';
import {
  INDIAN_STATES,
  stateCodeFromName,
  type StateCode,
} from '@/features/addresses/indianStates';
import { localDigits, normaliseIndianMobile } from '@/features/auth/phoneNumber';

const STATE_CODES = INDIAN_STATES.map((s) => s.code) as [StateCode, ...StateCode[]];

const optional = (max: number) => z.string().trim().max(max, 'validation.tooLong');

export const addressFormSchema = z
  .object({
    name: z.string().trim().min(1, 'validation.required').max(100, 'validation.tooLong'),
    phone: z.string().refine((v) => normaliseIndianMobile(v) !== null, 'validation.phone'),
    line1: z.string().trim().min(1, 'validation.required').max(200, 'validation.tooLong'),
    line2: optional(200),
    city: z.string().trim().min(1, 'validation.required').max(100, 'validation.tooLong'),
    state: z.enum(STATE_CODES, { message: 'validation.required' }).nullable(),
    pincode: z
      .string()
      .trim()
      .regex(/^[1-9][0-9]{5}$/, 'validation.pincode'),
    landmark: optional(200),
    isDefault: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.state === null)
      ctx.addIssue({ code: 'custom', path: ['state'], message: 'validation.required' });
  })
  .transform((v): AddressRequest => ({
    name: v.name,
    phone: normaliseIndianMobile(v.phone) ?? v.phone,
    line1: v.line1,
    line2: v.line2 || null,
    city: v.city,
    state: INDIAN_STATES.find((s) => s.code === v.state)?.name ?? '',
    pincode: v.pincode,
    landmark: v.landmark || null,
    isDefault: v.isDefault,
  }));

export type AddressFormValues = z.input<typeof addressFormSchema>;

export function emptyAddressForm(overrides: Partial<AddressFormValues> = {}): AddressFormValues {
  return {
    name: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: null,
    pincode: '',
    landmark: '',
    isDefault: false,
    ...overrides,
  };
}

export function addressToForm(a: Address): AddressFormValues {
  return {
    name: a.name,
    phone: localDigits(a.phone),
    line1: a.line1,
    line2: a.line2 ?? '',
    city: a.city,
    state: stateCodeFromName(a.state) ?? null,
    pincode: a.pincode,
    landmark: a.landmark ?? '',
    isDefault: a.isDefault,
  };
}

export const addressServerFields = {
  name: 'name',
  phone: 'phone',
  line1: 'line1',
  line2: 'line2',
  city: 'city',
  state: 'state',
  pincode: 'pincode',
  landmark: 'landmark',
} as const;
