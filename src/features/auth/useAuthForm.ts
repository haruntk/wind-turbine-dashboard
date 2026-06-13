import { useState } from 'react';
import { type ZodType } from 'zod';
import { ApiError } from '@/shared/api/problem';
import { type AuthResponse } from '@/shared/api/schemas';
import { useSession } from '@/shared/auth/session';

interface AuthFormState<T> {
  fieldErrors: Partial<Record<keyof T & string, string>>;
  formError: string | null;
  submitting: boolean;
  submit: (values: T) => Promise<boolean>;
}

/**
 * Shared submit pipeline for login/register: zod-validate locally (same rules
 * the backend enforces), call the API, map RFC-7807 `errors[]` entries
 * ("field: message") back onto fields.
 */
export function useAuthForm<T extends Record<string, string>>(
  schema: ZodType<T>,
  action: (values: T) => Promise<AuthResponse>,
): AuthFormState<T> {
  const signIn = useSession((s) => s.signIn);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof T & string, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(values: T): Promise<boolean> {
    setFieldErrors({});
    setFormError(null);

    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      const errors: Partial<Record<keyof T & string, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (typeof field === 'string' && !errors[field as keyof T & string]) {
          errors[field as keyof T & string] = issue.message;
        }
      }
      setFieldErrors(errors);
      return false;
    }

    setSubmitting(true);
    try {
      const auth = await action(parsed.data);
      signIn(auth);
      return true;
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.fieldErrors.length > 0) {
          const errors: Partial<Record<keyof T & string, string>> = {};
          for (const entry of error.fieldErrors) {
            const [field, ...rest] = entry.split(': ');
            if (field && rest.length > 0) {
              errors[field as keyof T & string] = rest.join(': ');
            }
          }
          setFieldErrors(errors);
        } else {
          setFormError(error.detail);
        }
      } else {
        setFormError(error instanceof Error ? error.message : 'Unexpected error.');
      }
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  return { fieldErrors, formError, submitting, submit };
}
