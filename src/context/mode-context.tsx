import { pace, night } from '@/constants/pace';
import type { RunningRoute } from '@/types/route';
import React, { createContext, useContext, useState } from 'react';

export interface ModeTheme {
  primary: string;
  light: string;
  dark: string;
  label: string;
  icon: string;
}

const theme: ModeTheme = {
  primary: '#A6331B',
  light: '#FBE5DE',
  dark: '#702211',
  label: 'Pace Partner',
  icon: '⚡',
};

interface ModeContextType {
  mode: 'pace_partner';
  theme: ModeTheme;
  colors: typeof pace;
  dark: boolean;
  toggleDark: () => void;
  route: RunningRoute | null;
  selectRoute: (route: RunningRoute | null) => void;
}

const ModeContext = createContext<ModeContextType | null>(null);

export function ModeProvider({ children }: { children: React.ReactNode }) {
  const [dark, setDark] = useState(false);
  const [route, selectRoute] = useState<RunningRoute | null>(null);
  return (
    <ModeContext.Provider
      value={{
        mode: 'pace_partner',
        theme,
        colors: dark ? night : pace,
        dark,
        toggleDark: () => setDark(!dark),
        route,
        selectRoute,
      }}
    >
      {children}
    </ModeContext.Provider>
  );
}

export function useRunMode() {
  const context = useContext(ModeContext);
  if (!context) {
    throw new Error('useRunMode must be used within a ModeProvider');
  }
  return context;
}
