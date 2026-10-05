import { motion } from "framer-motion";
import { Check, Compass, Rocket } from "lucide-react";

const PHASE_STYLE = {
  pre: { badge: "bg-teal-600", icon: Compass, ring: "border-teal-600 bg-teal-50", dot: "bg-teal-600 border-teal-600 text-white" },
  main: { badge: "bg-amber-600", icon: Rocket, ring: "border-amber-600 bg-amber-50", dot: "bg-amber-600 border-amber-600 text-white" },
};
// Irregular horizontal offsets so cards pop out from different places along the path
const OFFSETS = [0, 40, 12, 48, 24, 4, 44, 18];

const PersonaNode = ({ persona, course, index, first, selected, onSelect, style }) => {
  const left = index % 2 === 0;
  const off = OFFSETS[index % OFFSETS.length];
  const num = String(persona.order).padStart(2, "0");
  return (
    <motion.div
      initial={{ opacity: 0, x: left ? -90 : 90, y: 24, rotate: left ? -5 : 5, scale: 0.85 }}
      whileInView={{ opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }}
      viewport={{ once: true, margin: "-30px" }}
      transition={{ type: "spring", stiffness: 140, damping: 13, delay: (index % 3) * 0.06 }}
      style={{ "--off": `${off}px` }}
      className={`relative py-2 pl-14 md:w-[40%] md:pl-0 ${first ? "" : "md:-mt-10"} ${left ? "md:ml-[var(--off)]" : "md:ml-[calc(52%_+_48px_-_var(--off))]"}`}
    >
      <span className={`absolute left-5 top-1/2 z-10 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[11px] font-extrabold md:hidden ${selected ? style.dot : "border-slate-300 bg-white text-slate-500"}`}>
        {selected ? <Check className="h-4 w-4" /> : num}
      </span>
      <button type="button" onClick={() => onSelect(persona.id)} data-testid={`persona-option-${persona.id}`} aria-pressed={selected}
        className={`group flex w-full items-start gap-3 rounded-2xl border p-4 text-left shadow-sm transition-[transform,border-color,background-color] duration-200 hover:-translate-y-0.5 ${selected ? style.ring : "border-slate-200 bg-white hover:border-slate-300"}`}>
        <span className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 text-xs font-extrabold md:flex ${selected ? style.dot : "border-slate-200 bg-slate-50 text-slate-500 group-hover:border-slate-300"}`}>
          {selected ? <Check className="h-4 w-4" /> : num}
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-bold leading-snug text-slate-900 sm:text-base">{persona.text}</span>
          {course && <span className="mt-1 block text-xs leading-relaxed text-slate-500">{course.title}</span>}
        </span>
      </button>
    </motion.div>
  );
};

const PhaseMarker = ({ phase, style }) => {
  const Icon = style.icon;
  return (
    <div className="relative z-10 flex flex-col items-start gap-1 py-4 md:items-center">
      <span className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold text-white shadow-sm ${style.badge}`}>
        <Icon className="h-3.5 w-3.5" /> {phase.name}
      </span>
      <span className="bg-white px-2 text-xs text-slate-400">{phase.description}</span>
    </div>
  );
};

export const PersonaPicker = ({ phases, personas, courses, value, onChange }) => {
  let index = 0;
  return (
    <div className="relative overflow-x-hidden" data-testid="persona-picker">
      <div className="pointer-events-none absolute bottom-4 left-5 top-4 border-l-2 border-dashed border-slate-200 md:left-1/2" />
      {phases.map((phase) => {
        const style = PHASE_STYLE[phase.id] || PHASE_STYLE.pre;
        return (
          <div key={phase.id}>
            <PhaseMarker phase={phase} style={style} />
            {personas.filter((p) => p.phase === phase.id).map((p, i) => (
              <PersonaNode key={p.id} persona={p} index={index++} first={i === 0} style={style} selected={value === p.id} onSelect={onChange}
                course={courses.find((c) => c.persona_id === p.id)} />
            ))}
          </div>
        );
      })}
    </div>
  );
};
