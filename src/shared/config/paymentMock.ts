/**
 * Enables the simulated Sepay test-payment button in development or when explicitly opted in via
 * `VITE_PAYMENT_MOCK_ENABLED=true` at build time for staging/VPS verification.
 */
export function isPaymentMockUiEnabled(): boolean {
  return Boolean(import.meta.env.DEV || import.meta.env.VITE_PAYMENT_MOCK_ENABLED === 'true');
}
