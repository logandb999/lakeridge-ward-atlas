import { useRef } from 'react';
import type { ComponentProps, TouchEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PropertyDetail } from './PropertyDetail';
import { householdSwipeDirection } from '../lib/householdNavigation';
import type { Property } from '../types';

type Props = ComponentProps<typeof PropertyDetail> & {
  households: Property[];
  onSelectHousehold: (id: string) => void;
};

export function HouseholdDetailNavigator({ households, onSelectHousehold, ...detail }: Props) {
  const start = useRef<{ x: number; y: number; at: number } | null>(null);
  const index = households.findIndex(p => p.id === detail.property.id);
  const hasOthers = households.length > 1 && index >= 0;
  const navigate = (direction: -1 | 1) => {
    if (!hasOthers) return;
    onSelectHousehold(households[(index + direction + households.length) % households.length].id);
  };
  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    start.current = null;
    if (!hasOthers || event.touches.length !== 1 || !(event.target instanceof Element) ||
        event.target.closest('button, input, textarea, select, a, dialog, [contenteditable="true"], [role="dialog"], .fixed')) return;
    const touch = event.touches[0];
    start.current = { x: touch.clientX, y: touch.clientY, at: event.timeStamp };
  };
  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const from = start.current;
    start.current = null;
    if (!from || event.changedTouches.length !== 1 || event.touches.length || window.getSelection()?.isCollapsed === false) return;
    const touch = event.changedTouches[0];
    const direction = householdSwipeDirection(touch.clientX - from.x, touch.clientY - from.y, event.timeStamp - from.at);
    if (direction) navigate(direction);
  };

  return <div className="flex h-full min-h-0 flex-col" style={{ touchAction: 'pan-y pinch-zoom' }}
    onTouchStart={onTouchStart} onTouchMove={event => {
      if (!start.current || event.touches.length !== 1) { start.current = null; return; }
      const touch = event.touches[0];
      const dx = Math.abs(touch.clientX - start.current.x);
      const dy = Math.abs(touch.clientY - start.current.y);
      if (dy > 12 && dy > dx) start.current = null;
    }} onTouchEnd={onTouchEnd} onTouchCancel={() => { start.current = null; }}>
    {hasOthers && <nav aria-label="Households at this address" className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-sky-50 px-4 py-2 dark:border-slate-800 dark:bg-sky-950"
      onKeyDown={event => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault(); navigate(event.key === 'ArrowLeft' ? -1 : 1);
        }
      }}>
      <button type="button" aria-label="Previous household at this address" onClick={() => navigate(-1)}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sky-800 hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-sky-600 dark:text-sky-200 dark:hover:bg-sky-900">
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      </button>
      <div className="min-w-0 text-center">
        <p aria-live="polite" aria-atomic="true" className="text-sm font-semibold text-slate-900 dark:text-white">Household {index + 1} of {households.length}</p>
        <p className="text-xs text-slate-600 dark:text-slate-300"><span className="lg:hidden">Swipe left or right to switch</span><span className="hidden lg:inline">Other households at this address</span></p>
      </div>
      <button type="button" aria-label="Next household at this address" onClick={() => navigate(1)}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sky-800 hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-sky-600 dark:text-sky-200 dark:hover:bg-sky-900">
        <ChevronRight className="h-5 w-5" aria-hidden="true" />
      </button>
    </nav>}
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PropertyDetail key={detail.property.id} {...detail} />
    </div>
  </div>;
}
