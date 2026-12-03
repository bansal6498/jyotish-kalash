import { useLocalSearchParams } from 'expo-router';
import { EditBirthProfile } from '@/features/birth-profiles/EditBirthProfile';

export default function EditBirthProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EditBirthProfile id={id} />;
}
