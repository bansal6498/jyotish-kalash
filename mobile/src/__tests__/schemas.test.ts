import { addressFormSchema, emptyAddressForm } from '@/features/addresses/schema';
import { birthProfileFormSchema, emptyBirthProfileForm } from '@/features/birth-profiles/schema';

const place = {
  placeName: 'Kanpur, Uttar Pradesh',
  latitude: 26.46,
  longitude: 80.35,
  timeZoneId: 'Asia/Kolkata',
};

describe('birth profile form', () => {
  const valid = emptyBirthProfileForm({
    label: 'Self',
    name: 'Asha',
    gender: 'female',
    birthDate: '1990-05-17',
    birthTime: '14:30:00',
    place,
  });

  it('maps to the API request', () => {
    expect(birthProfileFormSchema.parse(valid)).toEqual({
      label: 'Self',
      name: 'Asha',
      gender: 'female',
      birthDate: '1990-05-17',
      birthTime: '14:30:00',
      timeUnknown: false,
      ...place,
      isPrimary: false,
    });
  });

  it('requires a time unless it is unknown, and drops the time when unknown', () => {
    const missing = birthProfileFormSchema.safeParse({ ...valid, birthTime: null });
    expect(missing.error?.issues.map((i) => i.message)).toEqual(['validation.timeRequired']);

    const unknown = birthProfileFormSchema.parse({ ...valid, timeUnknown: true });
    expect(unknown.birthTime).toBeNull();
  });

  it('rejects future dates and missing place/gender', () => {
    const result = birthProfileFormSchema.safeParse({
      ...valid,
      birthDate: '2999-01-01',
      place: null,
      gender: null,
    });
    expect(result.error?.issues.map((i) => i.message).sort()).toEqual(
      ['validation.futureDate', 'validation.placeRequired', 'validation.required'].sort(),
    );
  });
});

describe('address form', () => {
  const valid = emptyAddressForm({
    name: 'Asha',
    phone: '98765 43210',
    line1: '12 MG Road',
    city: 'Kanpur',
    state: 'UP',
    pincode: '208001',
  });

  it('maps to the API request with E.164 phone and English state name', () => {
    expect(addressFormSchema.parse(valid)).toEqual({
      name: 'Asha',
      phone: '+919876543210',
      line1: '12 MG Road',
      line2: null,
      city: 'Kanpur',
      state: 'Uttar Pradesh',
      pincode: '208001',
      landmark: null,
      isDefault: false,
    });
  });

  it.each(['012345', '20800', '2080011', 'abcdef'])('rejects pincode %s', (pincode) => {
    const result = addressFormSchema.safeParse({ ...valid, pincode });
    expect(result.error?.issues.map((i) => i.message)).toEqual(['validation.pincode']);
  });

  it('rejects a bad phone number and a missing state', () => {
    const result = addressFormSchema.safeParse({ ...valid, phone: '12345', state: null });
    expect(result.error?.issues.map((i) => i.message).sort()).toEqual([
      'validation.phone',
      'validation.required',
    ]);
  });
});
