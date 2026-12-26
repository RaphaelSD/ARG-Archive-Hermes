import { accountsEnabled } from '@/lib/auth/availability';
import { CONSENT_VERSION } from '@/lib/auth/consent';
import { NextResponse } from 'next/server';

import { normalizeEmail, verifyLoginCode } from '@/lib/auth/email-code';
import { createSession } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!accountsEnabled()) return NextResponse.json({ error: 'Вход отключён' }, { status: 403 });
  const body = await request.json().catch(() => null);
  const email = normalizeEmail(body?.email);
  const code = String(body?.code ?? '').trim();

  const consentAt = email && await verifyLoginCode(email, code);
  if (!email || !consentAt) {
    return NextResponse.json({ error: 'Неверный или просроченный код' }, { status: 400 });
  }

  const user = await prisma.user.upsert({
    where: { email },
    update: { consentAt, consentVersion: CONSENT_VERSION },
    create: { email, consentAt, consentVersion: CONSENT_VERSION },
  });

  await createSession(user.id);

  return NextResponse.json({
    user: { id: user.id, email: user.email, name: user.name ?? '', role: user.role },
  });
}
