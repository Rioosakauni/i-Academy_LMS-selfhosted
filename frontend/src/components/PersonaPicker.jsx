import { Check, Footprints } from "lucide-react";
import { JourneyItem, JourneyPath } from "@/components/Journey";

const PersonaCard = ({ persona, course, selected, onSelect }) => (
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
);

export const PersonaPicker = ({ personas, courses, value, onChange }) => (
  <JourneyPath testId="persona-picker">
    {personas.map((p, i) => (
      <JourneyItem key={p.id} index={i} marker={value === p.id}>
        <PersonaCard persona={p} selected={value === p.id} onSelect={onChange} course={courses.find((c) => c.persona_id === p.id)} />
      </JourneyItem>
    ))}
  </JourneyPath>
);
