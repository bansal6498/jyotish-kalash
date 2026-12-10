import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * The link the API puts in notifications and the jyotishkalash://consultations/{id} deep link.
 * The booking screen lives in the Consult tab, so send the user there.
 */
export default function ConsultationLink() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={{ pathname: '/consult/[id]', params: { id } }} />;
}
