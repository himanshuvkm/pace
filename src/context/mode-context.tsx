import React, { createContext, useContext, useState } from 'react';
import { useAuth } from './auth-context';

export type RunMode = 'pace_partner' | 'running_date';

export interface ModeTheme {
  primary: string;
  light: string;
  dark: string;
  label: string;
  icon: string;
  kicker: string;
}

export const MODE_THEMES: Record<RunMode, ModeTheme> = {
  pace_partner: {
    primary: '#10B981', // Athletic Emerald
    light: '#ECFDF5',
    dark: '#047857',
    label: 'Pace Partner',
    icon: '⚡',
    kicker: 'ATHLETIC PACE MODE',
  },
  running_date: {
    primary: '#F43F5E', // Vibrant Rose
    light: '#FFF1F2',
    dark: '#BE123C',
    label: 'Running Date',
    icon: '❤️',
    kicker: 'SOCIAL CHEMISTRY MODE',
  },
};

interface ModeContextType {
  mode: RunMode;
  setMode: (mode: RunMode) => void;
  toggleMode: () => void;
  theme: ModeTheme;
}

const ModeContext = createContext<ModeContextType | null>(null);

export function ModeProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const defaultMode: RunMode = user?.mode_preference === 'running_date' ? 'running_date' : 'pace_partner';
  const [selectedMode, setSelectedMode] = useState<RunMode | null>(null);

  const mode = selectedMode ?? defaultMode;

  const setMode = (newMode: RunMode) => {
    setSelectedMode(newMode);
  };

  const toggleMode = () => {
    setSelectedMode(mode === 'pace_partner' ? 'running_date' : 'pace_partner');
  };

  const theme = MODE_THEMES[mode];

  return (
    <ModeContext.Provider value={{ mode, setMode, toggleMode, theme }}>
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
