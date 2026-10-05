import { motion } from "framer-motion";
import { Check, Footprints } from "lucide-react";

// Irregular horizontal offsets so cards pop out from different places along the journey
const OFFSETS = [0, 40, 12, 48, 24, 4, 44, 18];

const PersonaNode = ({ persona, course, index, selected, onSelect }) => {
  const left = index % 2 === 0;
  const off = OFFSETS[index % OFFSETS.length];
  return (
    <motion.div
      initial={{ opacity: 0, x: left ? -90 : 90, y: 24, rotate: left ? -5 : 5, scale: 0.85 }}
      whileInView={{ opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }}
      viewport={{ once: true, margin: "-30px" }}
      transition={{ type: "spring", stiffness: 140, damping: 13, delay: (index % 3) * 0.06 }}
      style={{ "--off": `${off}px` }}
      className={`relative py-2 pl-12 md:w-[40%] md:pl-0 ${index === 0 ? "" : "md:-mt-10"} ${left ? "md:ml-[var(--off)]" : "md:ml-[calc(52%_+_48px_-_var(--off))]"}`}
    >
      <span className={`absolute left-5 top-1/2 z-10 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 md:hidden ${selected ? "border-amber-600 bg-amber-600" : "border-slate-300 bg-white"}`} />
      <button type="button" onClick={() => onSelect(persona.id)} data-testid={`persona-option-${persona.id}`} aria-pressed={selected}
        className={`group flex w-full items-start gap-3 rounded-2xl border p-4 text-left shadow-sm transition-[transform,border-color,background-color] duration-200 hover:-translate-y-0.5 ${selected ? "border-amber-600 bg-amber-50" : "border-slate-200 bg-white hover:border-slate-300"}`}>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${selected ? "bg-amber-600 text-white" : "bg-slate-100 text-slate-400 group-hover:text-slate-600"}`}>
          {selected ? <Check className="h-4 w-4" /> : <Footprints className="h-4 w-4" />}
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-bold leading-snug text-slate-900 sm:text-base">{persona.text}</span>
          {course && <span className="mt-1 block text-xs leading-relaxed text-slate-500">{course.title}</span>}
        </span>
      </button>
    </motion.div>
  );
};

export const PersonaPicker = ({ personas, courses, value, onChange }) => (
  <div className="relative overflow-x-hidden py-2" data-testid="persona-picker">
    <div className="pointer-events-none absolute bottom-4 left-5 top-4 border-l-2 border-dashed border-slate-200 md:left-1/2" />
    {personas.map((p, i) => (
      <PersonaNode key={p.id} persona={p} index={i} selected={value === p.id} onSelect={onChange}
        course={courses.find((c) => c.persona_id === p.id)} />
    ))}
  </div>
);
