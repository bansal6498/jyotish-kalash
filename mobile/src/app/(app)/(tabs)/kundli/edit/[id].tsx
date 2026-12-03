import { router, useLocalSearchParams } from 'expo-router';
import { EditBirthProfile } from '@/features/birth-profiles/EditBirthProfile';

/** Edit a saved Kundli's birth details without leaving the Kundli tab. */
export default function EditSavedKundliScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Deleted: this screen and the Kundli under it are both gone.
  return <EditBirthProfile id={id} onDeleted={() => router.dismiss(2)} />;
}
