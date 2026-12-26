import { pace, night } from '@/constants/pace';
import type { RunningRoute } from '@/types/route';
import React, { createContext, useContext, useState } from 'react';
import { useAuth } from './auth-context';

export type RunMode = 'pace_partner' | 'running_date';

export interface ModeTheme {
  primary: string;
  light: string;
  dark: string;
  label: string;
  icon: string;
}

export const MODE_THEMES: Record<RunMode, ModeTheme> = {
  pace_partner: {
    primary: '#A6331B',
    light: '#FBE5DE',
    dark: '#702211',
    label: 'Pace Partner',
    icon: '⚡',
  },
  running_date: {
    primary: '#1B543D',
    light: '#D9F3E3',
    dark: '#123426',
    label: 'Running Date',
    icon: '❤️',
  },
};

interface ModeContextType {
  mode: RunMode;
  setMode: (mode: RunMode) => void;
  toggleMode: () => void;
  theme: ModeTheme;
  colors: typeof pace;
  dark: boolean;
  toggleDark: () => void;
  route: RunningRoute | null;
  selectRoute: (route: RunningRoute | null) => void;
}

const ModeContext = createContext<ModeContextType | null>(null);

export function ModeProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const defaultMode: RunMode =
    user?.mode_preference === 'running_date' ? 'running_date' : 'pace_partner';
  const [selectedMode, setSelectedMode] = useState<RunMode | null>(null);

  const [dark, setDark] = useState(false);
  const [route, selectRoute] = useState<RunningRoute | null>(null);
  const mode = selectedMode ?? defaultMode;

  const setMode = (newMode: RunMode) => {
    setSelectedMode(newMode);
  };

  const toggleMode = () => {
    setSelectedMode(mode === 'pace_partner' ? 'running_date' : 'pace_partner');
  };

  const theme = MODE_THEMES[mode];

  return (
    <ModeContext.Provider
      value={{
        mode,
        setMode,
        toggleMode,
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
