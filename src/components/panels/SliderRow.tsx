import React from 'react';

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  defaultValue?: number;
  onChange: (val: number) => void;
  onCommit?: () => void;
}

export const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  defaultValue = 0,
  onChange,
  onCommit,
}) => {
  const isModified = value !== defaultValue;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-300 font-medium">{label}</span>
        <button
          type="button"
          onClick={() => {
            if (isModified) {
              onCommit?.();
              onChange(defaultValue);
            }
          }}
          title={isModified ? 'Nhấn để đặt lại về mặc định' : undefined}
          className={`tabular-nums px-1.5 py-0.5 rounded text-[11px] transition ${
            isModified
              ? 'bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500/30 cursor-pointer'
              : 'text-slate-400 cursor-default'
          }`}
        >
          {value > 0 && min < 0 ? `+${value}` : value}
          {unit}
        </button>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onPointerDown={() => onCommit?.()}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider"
      />
    </div>
  );
};
