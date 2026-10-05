import { motion } from "framer-motion";

// Irregular horizontal offsets so cards pop out from different places along the journey
const OFFSETS = [0, 40, 12, 48, 24, 4, 44, 18];

export const JourneyItem = ({ index, marker, children, overlap = "md:-mt-10" }) => {
  const left = index % 2 === 0;
  return (
    <motion.div
      initial={{ opacity: 0, x: left ? -90 : 90, y: 24, rotate: left ? -5 : 5, scale: 0.85 }}
      whileInView={{ opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }}
      viewport={{ once: true, margin: "-30px" }}
      transition={{ type: "spring", stiffness: 140, damping: 13, delay: (index % 3) * 0.06 }}
      style={{ "--off": `${OFFSETS[index % OFFSETS.length]}px` }}
      className={`relative py-2 pl-12 md:w-[40%] md:pl-0 ${index === 0 ? "" : overlap} ${left ? "md:ml-[var(--off)]" : "md:ml-[calc(52%_+_48px_-_var(--off))]"}`}
    >
      <span className={`absolute left-5 top-1/2 z-10 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 md:hidden ${marker ? "border-amber-600 bg-amber-600" : "border-slate-300 bg-white"}`} />
      {children}
    </motion.div>
  );
};

export const JourneyPath = ({ children, testId }) => (
  <div className="relative overflow-x-hidden py-2" data-testid={testId}>
    <div className="pointer-events-none absolute bottom-4 left-5 top-4 border-l-2 border-dashed border-slate-200 md:left-1/2" />
    {children}
  </div>
);
