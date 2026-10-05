import { Check, Compass, FileText, PlayCircle, Rocket } from "lucide-react";

const PHASE_STYLE = {
  pre: { badge: "bg-teal-600", icon: Compass, ring: "border-teal-600 bg-teal-50/60", chip: "bg-teal-600" },
  main: { badge: "bg-amber-600", icon: Rocket, ring: "border-amber-600 bg-amber-50/60", chip: "bg-amber-600" },
};

const PersonaCard = ({ persona, course, selected, onSelect, style }) => {
  const Icon = persona.phase === "pre" ? FileText : PlayCircle;
  return (
    <button type="button" onClick={() => onSelect(persona.id)} data-testid={`persona-option-${persona.id}`} aria-pressed={selected}
      className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${selected ? style.ring : "border-slate-200 bg-white hover:border-slate-300"}`}>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${selected ? `${style.chip} text-white` : "bg-slate-100 text-slate-500"}`}>
        {selected ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-bold leading-snug text-slate-900">{persona.text}</span>
        {course && <span className="mt-1 block text-xs text-slate-500">講座{course.number} {course.title}</span>}
      </span>
    </button>
  );
};

export const PersonaPicker = ({ phases, personas, courses, value, onChange }) => (
  <div className="space-y-6" data-testid="persona-picker">
    {phases.map((phase) => {
      const style = PHASE_STYLE[phase.id] || PHASE_STYLE.pre;
      const PhaseIcon = style.icon;
      return (
        <div key={phase.id}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-white ${style.badge}`}>
              <PhaseIcon className="h-3.5 w-3.5" /> {phase.name}
            </span>
            <span className="text-xs text-slate-400">{phase.description}</span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {personas.filter((p) => p.phase === phase.id).map((p) => (
              <PersonaCard key={p.id} persona={p} style={style} selected={value === p.id} onSelect={onChange}
                course={courses.find((c) => c.persona_id === p.id)} />
            ))}
          </div>
        </div>
      );
    })}
  </div>
);
