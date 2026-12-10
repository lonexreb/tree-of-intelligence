import { motion, useIsPresent, useReducedMotion } from "motion/react";
import { forwardRef, type ReactNode } from "react";

// Exiting content stays visible briefly, but must stop receiving input immediately.
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const reduced = useReducedMotion();
  const present = useIsPresent();
  return <motion.div className={className} inert={!present} aria-hidden={!present || undefined}
    initial={{ opacity: 0, height: reduced ? "auto" : 0 }}
    animate={{ opacity: 1, height: "auto" }}
    exit={{ opacity: 0, height: reduced ? "auto" : 0 }}
    transition={{ duration: reduced ? 0 : 0.22 }} style={{ overflow: "hidden" }}>
    {children}
  </motion.div>;
}

// Keep the host bridge mounted; only the view content participates in transitions.
export function ViewFrame({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const present = useIsPresent();
  return <motion.div className="workspace-body" inert={!present} aria-hidden={!present || undefined}
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    transition={{ duration: reduced ? 0 : 0.16 }}>{children}</motion.div>;
}

// Forward the ref so AnimatePresence can remove an exiting row from layout.
export const MotionRow = forwardRef<HTMLDivElement, { children: ReactNode; index: number }>(
  function MotionRow({ children, index }, ref) {
    const reduced = useReducedMotion();
    const present = useIsPresent();
    return <motion.div ref={ref} layout="position" inert={!present} aria-hidden={!present || undefined}
      initial={{ opacity: reduced ? 1 : 0, y: reduced ? 0 : 8 }}
      animate={{ opacity: 1, y: 0, transition: { duration: reduced ? 0 : 0.24, delay: reduced ? 0 : Math.min(index, 4) * 0.035 } }}
      exit={{ opacity: 0, y: reduced ? 0 : -4, transition: { duration: reduced ? 0 : 0.12 } }}
      transition={{ layout: { duration: reduced ? 0 : 0.24 } }}>
      {children}
    </motion.div>;
  }
);
