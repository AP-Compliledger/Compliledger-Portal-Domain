import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Info, ArrowRight } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { setApiBaseUrl } from '@/lib/api';
import CompanyPortal from '../CompanyPortal';

const QuickVerifyLegacy: React.FC = () => {
  useEffect(() => {
    setApiBaseUrl('https://poc-test-production.up.railway.app');
  }, []);

  return (
    <div className="space-y-4">
      <Alert className="bg-blue-500/10 border-blue-500/20">
        <Info className="h-4 w-4 text-blue-500" />
        <AlertDescription className="flex items-center justify-between">
          <span>
            <strong>Legacy Mode:</strong> This is the artifact-centric quick verification flow.
          </span>
          <Link
            to="/company/systems"
            className="text-primary hover:underline inline-flex items-center gap-1 ml-4"
          >
            Use Systems for Compliance Engine workflow
            <ArrowRight className="h-3 w-3" />
          </Link>
        </AlertDescription>
      </Alert>

      <CompanyPortal />
    </div>
  );
};

export default QuickVerifyLegacy;
