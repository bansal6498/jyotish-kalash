import { Eye, EyeOff, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { generatePassword } from '@/features/admins/api';

/** New-password input with show/hide and a "generate" button. */
export function PasswordInput({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
}) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);

  return (
    <div className="flex gap-2">
      <div className="relative flex-1">
        <Input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          value={value}
          aria-invalid={invalid}
          onChange={(e) => {
            onChange(e.target.value);
          }}
          className="pr-9 font-mono"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute top-1/2 right-1 -translate-y-1/2"
          aria-label={visible ? t('admins.hidePassword') : t('admins.showPassword')}
          onClick={() => {
            setVisible((v) => !v);
          }}
        >
          {visible ? <EyeOff /> : <Eye />}
        </Button>
      </div>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          onChange(generatePassword());
          setVisible(true);
        }}
      >
        <Wand2 />
        {t('admins.generate')}
      </Button>
    </div>
  );
}
