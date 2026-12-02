import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation } from 'react-router';
import { z } from 'zod';
import { Field } from '@/components/common/Field';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/authContext';
import { currentLanguage, LANGUAGES, setLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { fieldError } from '@/lib/forms';

const schema = z.object({
  email: z.email('validation.email'),
  password: z.string().min(1, 'validation.required'),
});
type Values = z.infer<typeof schema>;

export function LoginPage() {
  const { t } = useTranslation();
  const auth = useAuth();
  const location = useLocation();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });
  const { errors, isSubmitting } = form.formState;

  if (auth.status === 'signedIn') {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? '/'} replace />;
  }

  const onSubmit = form.handleSubmit(async ({ email, password }) => {
    setFormError(null);
    try {
      await auth.signIn(email.trim(), password);
    } catch (error) {
      setFormError(errorMessage(t, error));
    }
  });

  const language = currentLanguage();

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted/30 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <div className="mb-2 flex items-center gap-2">
            <img src="/favicon.svg" alt="" className="size-7" />
            <span className="font-heading text-sm font-semibold">{t('common.appName')}</span>
          </div>
          <CardTitle className="text-lg">{t('login.title')}</CardTitle>
          <CardDescription>{t('login.description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void onSubmit(e)}>
            <Field id="email" label={t('login.email')} error={fieldError(t, errors.email)}>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                autoFocus
                aria-invalid={!!errors.email}
                {...form.register('email')}
              />
            </Field>
            <Field id="password" label={t('login.password')} error={fieldError(t, errors.password)}>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                aria-invalid={!!errors.password}
                {...form.register('password')}
              />
            </Field>
            {formError && (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            )}
            <Button type="submit" size="lg" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {t('login.submit')}
            </Button>
          </form>
        </CardContent>
      </Card>
      <div className="flex gap-1 text-sm">
        {LANGUAGES.map((code) => (
          <Button
            key={code}
            variant={code === language ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => void setLanguage(code)}
          >
            {t(`languages.${code}`)}
          </Button>
        ))}
      </div>
    </div>
  );
}
