import { IconButton } from '@/components/IconButton';

export function AddButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return <IconButton icon="add" size={28} label={label} onPress={onPress} disabled={disabled} />;
}
