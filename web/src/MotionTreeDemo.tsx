import { useId, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

const topics = ["Video diffusion", "Autoregressive video", "Interactive simulation"];

export function MotionTreeDemo({ id }: { id: string }) {
  const [expanded, setExpanded] = useState(false);
  const branchId = useId();
  const reducedMotion = useReducedMotion();
  const drawDuration = reducedMotion ? 0 : 0.24;

  return <section id={id} className="motion-demo" aria-labelledby={id + "-title"}>
    <h2 id={id + "-title"}>Interactive tree · Sample data</h2>
    <button className="motion-demo-root" aria-expanded={expanded} aria-controls={branchId}
      onClick={() => setExpanded(value => !value)}>
      <span aria-hidden="true">{expanded ? "−" : "+"}</span>
      Video World Models
    </button>
    <motion.ul id={branchId} className="motion-demo-branches" inert={!expanded} aria-hidden={!expanded}
      initial={false} animate={{ height: expanded ? "auto" : 0, opacity: expanded ? 1 : 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.26 }} style={{ overflow: "hidden" }}>
      <AnimatePresence>{expanded && topics.map((topic, index) => {
        const delay = index * drawDuration;
        return <motion.li key={topic} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : 0.12 }}>
          <svg viewBox="0 0 44 56" aria-hidden="true">
            <motion.path d="M 18 0 V 20 Q 18 28 26 28 H 44"
              initial={reducedMotion ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ delay, duration: drawDuration, ease: "linear" }} />
            {index < topics.length - 1 && <motion.path d="M 18 20 V 56"
              initial={reducedMotion ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ delay: delay + drawDuration * 0.45, duration: drawDuration * 0.55, ease: "linear" }} />}
          </svg>
          <motion.span className="motion-demo-child"
            initial={reducedMotion ? false : { opacity: 0, x: -5 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: delay + drawDuration, duration: reducedMotion ? 0 : 0.18 }}>
            {topic}
          </motion.span>
        </motion.li>;
      })}</AnimatePresence>
    </motion.ul>
  </section>;
}
