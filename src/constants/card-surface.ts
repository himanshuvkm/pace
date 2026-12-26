import { pace } from './pace';

export const cardSurface = {
  backgroundColor: pace.white,
  borderRadius: 24,
  padding: 18,
  shadowColor: pace.ink,
  shadowOffset: { width: 0, height: 5 },
  shadowOpacity: 0.06,
  shadowRadius: 14,
  elevation: 2,
} as const;
