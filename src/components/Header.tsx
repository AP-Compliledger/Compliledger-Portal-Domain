
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import Logo from './Logo';
import { Sun, Moon } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { usePeraWallet } from '@/hooks/usePeraWallet';
import { Link, useLocation } from 'react-router-dom';

const Header = () => {
  const [isDarkMode, setIsDarkMode] = useState(false); // Default to light mode
  const { isConnected, shortAddress, connect, disconnect } = usePeraWallet();
  const location = useLocation();

  useEffect(() => {
    // Apply the theme to the document when it changes
    if (isDarkMode) {
      document.documentElement.classList.remove('light-mode');
      document.documentElement.classList.add('dark-mode');
    } else {
      document.documentElement.classList.remove('dark-mode');
      document.documentElement.classList.add('light-mode');
    }
  }, [isDarkMode]);

  const toggleTheme = () => {
    setIsDarkMode(!isDarkMode);
  };

  // Dynamic navbar styles based on theme toggle
  const navStyle: React.CSSProperties = isDarkMode
    ? {
        backgroundColor: 'rgba(20, 20, 20, 0.8)',
        borderBottomColor: 'rgb(56, 56, 56)',
        borderTopColor: 'rgb(56, 56, 56)',
        borderLeftColor: 'rgb(56, 56, 56)',
        borderRightColor: 'rgb(56, 56, 56)',
        color: 'rgb(242, 242, 242)'
      }
    : {
        backgroundColor: 'rgba(255, 255, 255, 0.85)',
        borderBottomColor: 'rgb(220, 220, 220)',
        borderTopColor: 'rgb(220, 220, 220)',
        borderLeftColor: 'rgb(220, 220, 220)',
        borderRightColor: 'rgb(220, 220, 220)',
        color: 'rgb(20, 20, 20)'
      };

  return (
    <div className="sticky top-0 z-50 px-3 border" style={navStyle}>
      <header className="w-full max-w-7xl mx-auto py-2 px-4 md:px-6 flex items-center justify-between">
        <div className="p-1">
          <Logo />
        </div>

        {/* Primary navigation */}
        <nav className="hidden md:flex items-center gap-2 text-sm">
          {[
            { to: '/compli', label: 'Home' },
            { to: '/company', label: 'Company' },
            { to: '/auditor', label: 'Auditor' },
            { to: '/users', label: 'Users' },
          ].map((item) => {
            const isActive = location.pathname === item.to || (item.to === '/compli' && location.pathname === '/');
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`px-3 py-1.5 rounded-md transition-colors text-inherit ${
                  isActive
                    ? 'bg-muted text-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right controls */}
        <div className="hidden md:flex items-center gap-3">
          {/* Theme toggle for desktop */}
          <div className="flex items-center gap-2 rounded-full px-2 py-1">
            <Moon size={18} className={`${isDarkMode ? 'text-primary' : 'text-muted-foreground'}`} />
            <Switch
              checked={!isDarkMode}
              onCheckedChange={toggleTheme}
              className="data-[state=checked]:bg-primary"
            />
            <Sun size={18} className={`${!isDarkMode ? 'text-primary' : 'text-muted-foreground'}`} />
          </div>
          <div className="rounded-2xl flex items-center gap-2">
            {isConnected ? (
              <Button variant="outline" onClick={disconnect} title="Disconnect Pera Wallet" className="h-9 px-3 py-1">
                {shortAddress}
              </Button>
            ) : (
              <Button onClick={connect} className="h-9 px-3 py-1">Connect Pera</Button>
            )}
          </div>
        </div>

        {/* Compact mobile nav */}
        <div className="md:hidden flex items-center gap-2">
          <Link to="/compli" className={`px-2 py-1 rounded-md text-xs text-inherit ${location.pathname==='/'||location.pathname==='/compli'?'bg-muted':'hover:bg-muted/50'}`}>Home</Link>
          <Link to="/company" className={`px-2 py-1 rounded-md text-xs text-inherit ${location.pathname==='/company'?'bg-muted':'hover:bg-muted/50'}`}>Company</Link>
          <Link to="/auditor" className={`px-2 py-1 rounded-md text-xs text-inherit ${location.pathname==='/auditor'?'bg-muted':'hover:bg-muted/50'}`}>Auditor</Link>
          <Link to="/users" className={`px-2 py-1 rounded-md text-xs text-inherit ${location.pathname==='/users'?'bg-muted':'hover:bg-muted/50'}`}>Users</Link>
        </div>
      </header>
    </div>
  );
};

export default Header;

