import type { PlanTier } from '../config/planLimits';
import { API_CONFIG, delay, requestJson, type ApiResult } from './apiClient';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface LoginResponse {
  email: string;
  plan: PlanTier;
  authToken: string;
}

export async function loginAccount(
  payload: LoginPayload
): Promise<ApiResult<LoginResponse>> {
  const email = payload.email.trim().toLowerCase();
  const password = payload.password;

  if (!email || !email.includes('@')) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  if (password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' };
  }

  if (API_CONFIG.useMock) {
    await delay(350);

    // Demo rule: agar email mein "free" likha hai toh Free account milega, warna Pro test kar sakte hain
    const simulatedPlan: PlanTier = email.includes('free') ? 'free' : 'premium';

    return {
      ok: true,
      data: {
        email,
        plan: simulatedPlan,
        authToken: `mock_tok_${crypto.randomUUID()}`,
      },
    };
  }

  return requestJson<LoginResponse>('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
}

export async function logoutAccount(authToken?: string): Promise<ApiResult<null>> {
  if (API_CONFIG.useMock) {
    await delay(150);
    return { ok: true, data: null };
  }

  return requestJson<null>('/auth/logout', {
    method: 'POST',
    authToken,
  });
}