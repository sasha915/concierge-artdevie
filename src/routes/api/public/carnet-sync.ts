import { createFileRoute } from '@tanstack/react-router';
import { createHash, timingSafeEqual } from 'node:crypto';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';

function json(body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
}

function sameSecret(a: string, b: string): boolean {
  const x = createHash('sha256').update(a, 'utf8').digest();
  const y = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(x, y);
}

/**
 * Carnet d'adresses (5 décembre) : appelée chaque heure par la tâche planifiée art-de-vie-carnet
 * (même secret du coffre que les alertes WhatsApp) ; copie les adresses publiables de ClickUp dans l'application.
 */
export const Route = createFileRoute('/api/public/carnet-sync')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
        const bearer = /^Bearer ([^\s,]+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? '';
        const { data: secret } = await supabaseAdmin.rpc('notify_webhook_secret');
        if (!secret || !bearer || !sameSecret(bearer, secret as string)) {
          const unauthorized = await authenticateCronRequest(request);
          if (unauthorized) return unauthorized;
        }
        const { syncCarnet } = await import('@/lib/carnet.server');
        try {
          return json(await syncCarnet(supabaseAdmin));
        } catch (err) {
          return json({ error: String(err instanceof Error ? err.message : err).slice(0, 200) });
        }
      },
    },
  },
});
