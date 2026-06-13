import { type ReactNode } from 'react';
import { LazyMotion, MotionConfig, domAnimation, m } from 'motion/react';

/**
 * Motion foundation. LazyMotion + `m` keeps the animation runtime at the
 * domAnimation feature set (~half of the full library); `reducedMotion="user"`
 * disables transform animation for users who asked the OS for calm.
 *
 * Spring is tuned mechanical — fast settle, no bounce — per the WindGuard
 * design direction ("motion is mechanical", windguard-evolution.md §2.5).
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}

const PAGE_SPRING = { type: 'spring', stiffness: 420, damping: 36, mass: 0.6 } as const;

interface PageEnterProps {
  children: ReactNode;
  className?: string;
  /** Re-keying remounts the transition (e.g. on route change). */
  id?: string;
}

/** Standalone enter for cards/blocks outside the route shell (e.g. auth card). */
export function Rise({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <m.div
      className={className}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={PAGE_SPRING}
    >
      {children}
    </m.div>
  );
}

/** Single enter transition for route content: small rise + fade, spring-settled. */
export function PageEnter({ children, className, id }: PageEnterProps) {
  return (
    <m.div
      key={id}
      className={className}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={PAGE_SPRING}
      style={{ minHeight: '100%' }}
    >
      {children}
    </m.div>
  );
}
