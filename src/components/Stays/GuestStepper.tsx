import { Minus, Plus } from "lucide-react";

type Props = { value: number; min?: number; max: number; onChange: (v: number) => void; label?: string };

export default function GuestStepper({ value, min = 1, max, onChange, label = "Guests" }: Props) {
  const btn =
    "grid h-9 w-9 place-items-center rounded-full border border-gray-300 text-gray-800 transition-colors hover:border-gray-600 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-gray-300";
  return (
    <div className="inline-flex items-center gap-3" role="group" aria-label={label}>
      <button type="button" className={btn} onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`Fewer ${label.toLowerCase()}`}>
        <Minus className="h-4 w-4" aria-hidden />
      </button>
      <output className="min-w-6 text-center text-base font-semibold tabular-nums text-gray-900" aria-live="polite">
        {value}
      </output>
      <button type="button" className={btn} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`More ${label.toLowerCase()}`}>
        <Plus className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
