import { isDevCodeDisplayEnabled, isMailConfigured } from '@/lib/mail';

// Server-only. These are public details of the operator, never SMTP credentials.
export function operatorInfo() {
  const name = process.env.OPERATOR_NAME?.trim();
  const address = process.env.OPERATOR_ADDRESS?.trim();
  const contact = process.env.OPERATOR_CONTACT?.trim();
  const processors = process.env.OPERATOR_PROCESSORS?.trim();
  const logs = process.env.OPERATOR_LOG_POLICY?.trim();
  if (!name || !address || !contact || !processors || !logs || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) return null;
  return { name, address, contact, processors, logs };
}

export function accountsEnabled() {
  if (!process.env.DATABASE_URL) return false;
  if (isDevCodeDisplayEnabled() && !isMailConfigured()) return true;
  return Boolean(process.env.ACCOUNTS_ENABLED === 'true' && operatorInfo() &&
    (process.env.AUTH_CODE_SECRET?.length ?? 0) >= 32 && isMailConfigured());
}
