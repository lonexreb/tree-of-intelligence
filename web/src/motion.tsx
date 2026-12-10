import { motion, useIsPresent, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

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
