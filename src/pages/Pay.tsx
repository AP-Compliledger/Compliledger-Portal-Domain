import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';

function getAuth() {
  try {
    const raw = localStorage.getItem('auth_user_v1');
    if (!raw) return { email: null, wallet: null } as const;
    const u = JSON.parse(raw);
    return {
      email: typeof u?.email === 'string' ? u.email : null,
      wallet: typeof u?.wallet_address === 'string' ? u.wallet_address : null,
    } as const;
  } catch {
    return { email: null, wallet: null } as const;
  }
}

const Pay: React.FC = () => {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const ret = params.get('return') || '/company';
  const auth = useMemo(() => getAuth(), []);

  const site = (import.meta.env.VITE_PUBLIC_SITE_URL as string) || (typeof window !== 'undefined' ? window.location.origin : '');
  const return_url = `${site}/pay/success`;
  const cancel_url = `${site}/pay/cancel`;

  const payNow = async () => {
    try {
      setBusy(true);
      const { data, error } = await supabase.functions.invoke('stripe-create-checkout', {
        body: {
          user_email: auth.email,
          wallet_address: auth.wallet,
          return_url,
          cancel_url,
          return_path: ret,
        },
      });
      if (error) throw error;
      if ((data as any)?.already_paid) {
        toast.success('Already paid. Redirecting...');
        nav(ret, { replace: true });
        return;
      }
      const url = (data as any)?.url as string | undefined;
      if (!url) throw new Error('No checkout URL returned');
      window.location.href = url;
    } catch (e: any) {
      try { console.error('[ui] checkout create failed', e); } catch {}
      toast.error('We could not start checkout. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto p-6">
      <Card className="cosmic-glass">
        <CardHeader>
          <CardTitle>Unlock CompliPortal</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            In 5 minutes, prove your product meets FedRAMP standards — upload, verify, and download your compliance report for $1
          </p>
          <div className="flex gap-3">
            <Button onClick={payNow} disabled={busy} className="min-w-40">
              {busy ? 'Redirecting...' : 'Pay $1'}
            </Button>
            <Button variant="outline" onClick={() => nav('/')}>Cancel</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Pay;
