import { useState } from "react";
import { ChevronDown, ChevronUp, Sparkles } from "lucide-react";

const steps = [
  ["1", "Brain Dump", "Capture everything on your mind."],
  ["2", "Organize", "Turn thoughts into clear tasks."],
  ["3", "Tasks", "Choose what deserves attention."],
  ["4", "Daily Planner", "Plan a realistic day."],
  ["5", "Focus", "Work on one manageable step."],
  ["6", "Review", "Recover gently and begin again."]
];

export function GettingStarted() {
  const [open, setOpen] = useState(false);

  return (
    <section className="getting-started">
      <button className="getting-started-toggle" onClick={() => setOpen((value) => !value)}>
        <span><Sparkles size={16} /> Getting Started</span>
        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
      {open && (
        <div className="getting-started-grid">
          {steps.map(([number, title, description]) => (
            <div key={title}>
              <span>{number}</span>
              <strong>{title}</strong>
              <p>{description}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
