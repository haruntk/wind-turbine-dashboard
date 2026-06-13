import { z } from 'zod';
import { api } from '@/shared/api/client';
import { authResponseSchema, type AuthResponse } from '@/shared/api/schemas';

/** Client-side mirrors of the backend bean-validation rules (RegisterRequestDto). */
export const PASSWORD_RULE = /^(?=.*[A-Z])(?=.*[a-z])(?=.*\d).{8,}$/;

export const loginFormSchema = z.object({
  email: z.string().min(1, 'Email is required.').email('A valid email address is required.'),
  password: z.string().min(1, 'Password is required.'),
});
export type LoginForm = z.infer<typeof loginFormSchema>;

export const registerFormSchema = z.object({
  username: z
    .string()
    .min(3, 'Username must be between 3 and 50 characters.')
    .max(50, 'Username must be between 3 and 50 characters.'),
  email: z.string().min(1, 'Email is required.').email('A valid email address is required.'),
  password: z
    .string()
    .regex(
      PASSWORD_RULE,
      'At least 8 characters, with an uppercase letter, a lowercase letter, and a digit.',
    ),
});
export type RegisterForm = z.infer<typeof registerFormSchema>;

export function login(form: LoginForm): Promise<AuthResponse> {
  return api.post('/api/auth/login', form, authResponseSchema, true);
}

export function register(form: RegisterForm): Promise<AuthResponse> {
  return api.post('/api/auth/register', form, authResponseSchema, true);
}
