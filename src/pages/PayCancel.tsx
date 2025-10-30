import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const PayCancel: React.FC = () => {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const ret = params.get('return') || '/company';

  return (
    <div className="max-w-xl mx-auto p-6">
      <Card className="cosmic-glass">
        <CardHeader>
          <CardTitle>Payment Canceled</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">You canceled the checkout. You can try again anytime.</p>
          <div className="flex gap-3">
            <Button onClick={() => nav(`/pay?return=${encodeURIComponent(ret)}`, { replace: true })}>Try Again</Button>
            <Button variant="outline" onClick={() => nav('/', { replace: true })}>Go Home</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default PayCancel;
