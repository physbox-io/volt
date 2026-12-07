import { NumberInput } from '@physbox-io/ui';

export interface SliderNumberInputProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  integer?: boolean;
  unit?: string;
  extraReadout?: string;
  disabled?: boolean;
  accentClass?: string;
  inputId?: string;
  labelClassName?: string;
  onChange: (value: number) => void;
}

/**
 * Combined range slider + directly typeable `@physbox-io/ui` NumberInput.
 * Lets users scrub smoothly or type an exact numeric value.
 */
export function SliderNumberInput({
  label,
  value,
  min,
  max,
  step = 1,
  integer = false,
  unit,
  extraReadout,
  disabled = false,
  accentClass = 'accent-indigo-600',
  inputId,
  labelClassName = 'font-medium text-gray-700 dark:text-slate-300',
  onChange,
}: SliderNumberInputProps) {
  const safeVal = Number.isFinite(value) ? value : min;
  const sliderVal = Math.max(min, Math.min(max, safeVal));

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        <label htmlFor={inputId} className={labelClassName}>
          {label}
        </label>
        <div className="flex items-center gap-1 shrink-0">
          <NumberInput
            id={inputId}
            value={safeVal}
            min={min}
            max={max}
            step={step}
            integer={integer}
            disabled={disabled}
            fallbackOnBlur={safeVal}
            onChange={v => {
              if (v !== undefined && Number.isFinite(v)) onChange(v);
            }}
            className="w-16 text-right font-mono text-[11px] border border-gray-300 dark:border-slate-700 rounded px-1.5 py-0.5 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
          />
          {unit && (
            <span className="font-mono text-[11px] text-gray-500 dark:text-slate-400">
              {unit}
            </span>
          )}
          {extraReadout && (
            <span className="font-mono text-[10px] text-gray-500 dark:text-slate-400">
              {extraReadout}
            </span>
          )}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={sliderVal}
        onChange={e => {
          const parsed = integer ? parseInt(e.target.value, 10) : Number(e.target.value);
          if (Number.isFinite(parsed)) onChange(parsed);
        }}
        className={`w-full ${accentClass} ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
      />
    </div>
  );
}
