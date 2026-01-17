import React from 'react';
import Header from '@/components/Header';
import LandingPage from '@/components/LandingPage';

const Index = () => {
  return (
    <div className="min-h-screen flex flex-col text-foreground bg-background">
      <Header />
      <main className="flex-1">
        <LandingPage />
      </main>
    </div>
  );
};

export default Index;

