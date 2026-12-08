import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db/prisma';
import { exchangeCode } from '@/lib/social/oauth';
import { encrypt } from '@/lib/encryption';
// Every redirect below is built by hand with `new URL(...)`, which Next's basePath
// does NOT rewrite. Without this prefix they land on `/` and 404 instead of
// returning to the dashboard under `/aicrm`.
import { withBasePath } from '@/lib/base-path';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ platform: string }> }
) {
  const { platform } = await params;
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const error = url.searchParams.get('error');

  if (error) {
    return NextResponse.redirect(
      new URL(withBasePath(`/?socialError=${encodeURIComponent(error)}`), request.url)
    );
  }

  if (!code || !state) {
    return NextResponse.redirect(
      new URL(withBasePath('/?socialError=missing_code'), request.url)
    );
  }

  const agentId = state.split(':')[0];

  try {
    const baseUrl = process.env.APP_URL || `http://${request.headers.get('host')}`;
    const redirectUri = `${baseUrl}/api/social/callback/${platform}`;

    const { accessToken, refreshToken } = await exchangeCode(
      platform,
      code,
      redirectUri
    );

    const encryptedToken = encrypt(accessToken);
    const encryptedRefresh = refreshToken ? encrypt(refreshToken) : null;

    // SocialAccount lost its agentId_platform compound unique and expiresAt in
    // the schema split (and requires tenantId now) — find-then-write instead of
    // upsert, resolving the tenant through the agent's brokerage.
    const agent = await prisma.agent.findUnique({
      where: { id: agentId },
      select: { brokerageId: true },
    });
    const b = agent
      ? await prisma.brokerage.findUnique({
          where: { id: agent.brokerageId },
          select: { tenantId: true },
        })
      : null;

    const existing = await prisma.socialAccount.findFirst({
      where: { agentId, platform },
    });
    // Fail closed. This is a WRITE path: `tenantId: b?.tenantId ?? ''` used to create
    // a SocialAccount under an empty tenant string, an orphan that the tenant-scoped
    // queries in /api/social/* can never find again. An OAuth callback that cannot
    // resolve its tenant must not persist anything — it reports the failure and
    // sends the user back instead.
    if (!b?.tenantId) {
      return NextResponse.redirect(
        new URL(
          withBasePath(
            `/?socialError=${encodeURIComponent(`Could not resolve a tenant for this account (${platform}); nothing was saved`)}`
          ),
          request.url
        )
      );
    }
    const data = {
      agentId,
      platform,
      accessToken: encryptedToken,
      refreshToken: encryptedRefresh,
    };
    if (existing) {
      await prisma.socialAccount.update({ where: { id: existing.id }, data });
    } else {
      await prisma.socialAccount.create({
        data: { ...data, tenantId: b.tenantId },
      });
    }

    return NextResponse.redirect(
      new URL(withBasePath(`/?socialConnected=${encodeURIComponent(platform)}`), request.url)
    );
  } catch (err) {
    console.error('OAuth callback error:', err);
    return NextResponse.redirect(
      new URL(
        withBasePath(
          `/?socialError=${encodeURIComponent(err instanceof Error ? err.message : 'oauth_failed')}`
        ),
        request.url
      )
    );
  }
}
