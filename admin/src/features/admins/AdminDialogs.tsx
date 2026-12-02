import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Loader2, Plus } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { Field } from '@/components/common/Field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PasswordInput } from '@/features/admins/PasswordInput';
import {
  MIN_PASSWORD_LENGTH,
  useCreateAdmin,
  useResetAdminPassword,
  type AdminAccount,
} from '@/features/admins/api';
import { applyFieldErrors, errorMessage } from '@/lib/errors';
import { fieldError } from '@/lib/forms';

const password = z
  .string()
  .min(MIN_PASSWORD_LENGTH, 'validation.password')
  .max(128, 'validation.password');

const createSchema = z.object({
  name: z.string().trim().min(2, 'validation.nameLength').max(100, 'validation.nameLength'),
  email: z.email('validation.email').max(256, 'validation.email'),
  role: z.enum(['owner', 'astrologer']),
  password,
});
type CreateValues = z.infer<typeof createSchema>;

export function AddAdminDialog() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const create = useCreateAdmin();
  const form = useForm<CreateValues>({
    resolver: zodResolver(createSchema),
    defaultValues: { name: '', email: '', role: 'astrologer', password: '' },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    create.mutate(
      { ...values, name: values.name.trim(), email: values.email.trim() },
      {
        onSuccess: () => {
          toast.success(t('admins.created'));
          setOpen(false);
          form.reset();
        },
        onError: (error) => {
          applyFieldErrors(error, form.setError, ['name', 'email', 'role', 'password']);
          toast.error(errorMessage(t, error));
        },
      },
    );
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) form.reset();
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus />
          {t('admins.add')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{t('admins.addTitle')}</DialogTitle>
            <DialogDescription>{t('admins.addDescription')}</DialogDescription>
          </DialogHeader>
          <Field
            id="admin-name"
            label={t('admins.columns.name')}
            error={fieldError(t, errors.name)}
          >
            <Input id="admin-name" aria-invalid={!!errors.name} {...form.register('name')} />
          </Field>
          <Field
            id="admin-email"
            label={t('admins.columns.email')}
            error={fieldError(t, errors.email)}
          >
            <Input
              id="admin-email"
              type="email"
              autoComplete="off"
              aria-invalid={!!errors.email}
              {...form.register('email')}
            />
          </Field>
          <Field
            id="admin-role"
            label={t('admins.columns.role')}
            error={fieldError(t, errors.role)}
          >
            <Controller
              control={form.control}
              name="role"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="admin-role" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="astrologer">{t('roles.astrologer')}</SelectItem>
                    <SelectItem value="owner">{t('roles.owner')}</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field
            id="admin-password"
            label={t('admins.initialPassword')}
            hint={t('admins.passwordHint', { min: MIN_PASSWORD_LENGTH })}
            error={fieldError(t, errors.password)}
          >
            <Controller
              control={form.control}
              name="password"
              render={({ field }) => (
                <PasswordInput
                  id="admin-password"
                  value={field.value}
                  onChange={field.onChange}
                  invalid={!!errors.password}
                />
              )}
            />
          </Field>
          <DialogFooter>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending && <Loader2 className="animate-spin" />}
              {t('admins.add')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const resetSchema = z.object({ password });
type ResetValues = z.infer<typeof resetSchema>;

export function ResetPasswordDialog({ account }: { account: AdminAccount }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const reset = useResetAdminPassword();
  const form = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: '' },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(({ password: value }) => {
    reset.mutate(
      { id: account.id, password: value },
      {
        onSuccess: () => {
          toast.success(t('admins.passwordReset', { name: account.name }));
          setOpen(false);
          form.reset();
        },
        onError: (error) => {
          applyFieldErrors(error, form.setError, ['password']);
          toast.error(errorMessage(t, error));
        },
      },
    );
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) form.reset();
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <KeyRound />
          {t('admins.resetPassword')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{t('admins.resetTitle', { name: account.name })}</DialogTitle>
            <DialogDescription>{t('admins.resetDescription')}</DialogDescription>
          </DialogHeader>
          <Field
            id="reset-password"
            label={t('admins.newPassword')}
            hint={t('admins.passwordHint', { min: MIN_PASSWORD_LENGTH })}
            error={fieldError(t, errors.password)}
          >
            <Controller
              control={form.control}
              name="password"
              render={({ field }) => (
                <PasswordInput
                  id="reset-password"
                  value={field.value}
                  onChange={field.onChange}
                  invalid={!!errors.password}
                />
              )}
            />
          </Field>
          <DialogFooter>
            <Button type="submit" disabled={reset.isPending}>
              {reset.isPending && <Loader2 className="animate-spin" />}
              {t('admins.resetPassword')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
