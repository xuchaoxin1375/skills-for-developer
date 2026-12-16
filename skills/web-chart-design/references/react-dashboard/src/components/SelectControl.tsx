export interface SelectOption {
  value: number;
  label: string;
  disabled?: boolean;
  title?: string;
}

export function SelectControl({
  label,
  value,
  options,
  onChange,
  ariaLabel,
  disabled,
}: {
  label: string;
  value: number;
  options: SelectOption[];
  onChange: (value: number) => void;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  return (
    <label className="flex min-w-0 items-center gap-2 text-ui font-medium text-slate-500">
      <span className="whitespace-nowrap">{label}</span>
      <select
        aria-label={ariaLabel ?? label}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-10 min-w-0 rounded-lg border border-slate-200 bg-white px-2 text-input text-slate-700 shadow-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 md:h-8 md:text-ui"
      >
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            title={option.title}
          >
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
