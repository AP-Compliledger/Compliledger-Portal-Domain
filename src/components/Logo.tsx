import React from 'react';
import { Link } from 'react-router-dom';

const Logo = () => {
  return (
    <Link to="/compli" aria-label="Go to Compli home" className="flex items-center gap-2 hover:opacity-90 transition-opacity min-w-0">
      <img
        src="/Logo.png"
        alt="CompliLedger logo"
        className="h-8 w-auto select-none shrink-0"
        draggable={false}
      />
      <span className="text-base md:text-xl font-semibold tracking-tight leading-none truncate max-w-[44vw] sm:max-w-none">
        CompliLedger
      </span>
    </Link>
  );
};

export default Logo;
