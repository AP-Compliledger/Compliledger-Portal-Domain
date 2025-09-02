import React from 'react';
import { Link } from 'react-router-dom';

const Logo = () => {
  return (
    <Link to="/compli" aria-label="Go to Compli home" className="flex items-center gap-2 hover:opacity-90 transition-opacity">
      <img
        src="/Logo.png"
        alt="CompliLedger"
        className="h-8 w-auto select-none"
        draggable={false}
      />
      <span className="text-lg md:text-xl font-semibold tracking-tight">CompliLedger</span>
    </Link>
  );
};

export default Logo;
