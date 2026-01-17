import React, { useEffect } from 'react';
import LandingPage from '@/components/LandingPage';

const CompliPortalHome = () => {
  useEffect(() => {
    try {
      const g: any = (window as any).gtag;
      if (typeof g === 'function') {
        g('event', 'view_home', {
          page_location: window.location.href,
          page_path: window.location.pathname + window.location.search,
          page_title: 'Home',
        });
      }
    } catch {}
  }, []);

  return <LandingPage />;
};

export default CompliPortalHome;