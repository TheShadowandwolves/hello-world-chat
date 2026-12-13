import { createContext, useContext, type ReactNode } from 'react';
import type { Bootstrap } from '../lib/types';
export interface HwcState {
    data: Bootstrap;
    refresh: () => Promise<void>;
    toast: (message: string) => void;
    open: (title: string, content: ReactNode) => void;
    close: () => void;
    online: boolean;
    revision: number;
    logout: () => Promise<void>;
}
export const HwcContext = createContext<HwcState | null>(null);
export function useHwc() { const context = useContext(HwcContext); if (!context)
    throw new Error('HWC is not ready.'); return context; }
