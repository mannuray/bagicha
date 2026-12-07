import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { z } from 'zod';
import icon from '../assets/budtale-icon.webp';
import { useApi } from '../lib/api-client';
import { ApiError } from '../lib/errors';
import { messageFor } from '../lib/messages';
import { useAdminSession } from '../lib/session';
import { Button, TextField } from '../ui';

const loginSchema = z.object({
  access_token: z.string(),
  admin: z.object({ id: z.string(), email: z.string() }),
});

function loginProblem(err: unknown): string {
  if (err instanceof ApiError && err.code === 'ADMIN_LOGIN_FAILED') return 'Email or password is not right';
  return messageFor(err);
}

export function LoginScreen() {
  const api = useApi();
  const navigate = useNavigate();
  const { token, expired, session } = useAdminSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const login = useMutation({
    mutationFn: () => api.send('POST', '/admin/auth/login', { email, password }, loginSchema),
    onSuccess: (res) => {
      session.signIn(res.access_token, res.admin);
      navigate('/', { replace: true });
    },
  });

  if (token) return <Navigate to="/" replace />;

  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <form
        className="flex w-full max-w-sm flex-col gap-5 rounded-3xl bg-surface-container-lowest p-8 shadow-sm"
        onSubmit={(e) => {
          e.preventDefault();
          login.mutate();
        }}
      >
        <div className="flex flex-col items-center gap-3">
          <img src={icon} width={64} height={64} alt="Budtale logo" />
          <h1 className="font-headline text-2xl font-bold text-primary">Budtale admin</h1>
        </div>
        {expired && !login.isError && (
          <p className="rounded-xl bg-surface-container px-3 py-2 font-body text-sm">Your admin session ended. Sign in again.</p>
        )}
        <TextField label="Email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {login.isError && (
          <p role="alert" className="rounded-xl bg-error-container px-3 py-2 font-body text-sm text-on-error-container">
            {loginProblem(login.error)}
          </p>
        )}
        <Button type="submit" disabled={login.isPending}>
          Sign in
        </Button>
      </form>
    </main>
  );
}
