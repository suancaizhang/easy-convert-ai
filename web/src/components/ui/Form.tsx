"use client";

import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** 参数区的一个字段：标签 + 控件 + 可选提示 */
export function Field({ label, hint, htmlFor, children, className }: { label: ReactNode; hint?: ReactNode; htmlFor?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-2", className)}>
      <label htmlFor={htmlFor} className="block text-[13px] font-medium text-secondary">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function TextInput({ className, invalid, ...rest }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return (
    <input
      className={cn(
        "h-10 w-full rounded-md border bg-card px-3 text-sm text-primary shadow-inner transition-[border-color,box-shadow] placeholder:text-faint",
        invalid
          ? "border-error-fg/60 focus:border-error-fg focus:outline-none focus:ring-[3px] focus:ring-error-fg/25"
          : "border-border-strong hover:border-brand-light focus:border-brand focus:outline-none focus:ring-[3px] focus:ring-[var(--ring)]",
        className
      )}
      {...rest}
    />
  );
}

type Option<T extends string | number> = { value: T; label: ReactNode };

/** 单个选项按钮；供 SegmentedChoice 与自定义布局共用，保证外观一致 */
export function ChoiceButton<T extends string | number>({
  option,
  selected,
  onChange,
  className,
}: {
  option: Option<T>;
  selected: boolean;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={() => onChange(option.value)}
      className={cn(
        "min-h-10 rounded-md border px-3 py-2 text-[13px] leading-tight transition-[background-color,border-color,color,box-shadow] duration-150",
        selected
          ? "border-brand bg-brand-surface font-medium text-brand shadow-inner"
          : "border-border-strong bg-card text-secondary hover:border-brand-light hover:bg-well",
        className
      )}
    >
      {option.label}
    </button>
  );
}

/** 分段选择：用于质量、角度、位置、输出格式等互斥选项 */
export function SegmentedChoice<T extends string | number>({
  options,
  value,
  onChange,
  label,
  columns,
  className,
}: {
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  columns?: number;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("grid grid-cols-[repeat(var(--cols),minmax(0,1fr))] gap-2", className)}
      style={{ "--cols": columns ?? options.length } as React.CSSProperties}
    >
      {options.map((opt) => (
        <ChoiceButton key={String(opt.value)} option={opt} selected={opt.value === value} onChange={onChange} />
      ))}
    </div>
  );
}

/** 滑杆：自绘轨道与滑块，三种内核外观一致；填充比例由 --pct 控制 */
export function RangeInput({ className, min = 0, max = 100, value, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  const pct = ((Number(value) - Number(min)) / (Number(max) - Number(min))) * 100;
  return (
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      className={cn("range-input h-5 w-full cursor-pointer appearance-none bg-transparent", className)}
      style={{ "--pct": `${Math.min(100, Math.max(0, pct))}%` } as React.CSSProperties}
      {...rest}
    />
  );
}
