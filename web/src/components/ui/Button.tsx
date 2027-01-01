import type { ButtonHTMLAttributes, AnchorHTMLAttributes, ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium font-ui select-none " +
  "transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out " +
  "disabled:cursor-not-allowed " +
  "active:enabled:translate-y-px ";

const variants: Record<Variant, string> = {
  primary:
    "bg-brand text-on-brand shadow-sm hover:bg-brand-hover hover:shadow-md disabled:border disabled:border-border disabled:bg-well disabled:text-faint disabled:shadow-none",
  secondary:
    "border border-border-strong bg-card text-primary hover:bg-well hover:border-brand-light disabled:text-faint disabled:hover:bg-card disabled:hover:border-border-strong",
  ghost: "text-secondary hover:bg-well hover:text-primary disabled:text-faint disabled:hover:bg-transparent",
  danger:
    "bg-error-bg text-error-fg hover:border-error-fg/30 hover:bg-error-bg disabled:text-faint",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px]",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-[15px]",
};

type CommonProps = {
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
};

type ButtonProps = CommonProps & ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined };
type LinkProps = CommonProps & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

export function Button({ variant = "primary", size = "md", className, children, ...rest }: ButtonProps | LinkProps) {
  const classes = cn(base, variants[variant], sizes[size], className);
  if ("href" in rest && rest.href) {
    const { href, variant: _v, size: _s, ...anchor } = rest as LinkProps;
    return (
      <Link href={href} className={classes} {...anchor}>
        {children}
      </Link>
    );
  }
  const button = rest as ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button type={button.type ?? "button"} className={classes} {...button}>
      {children}
    </button>
  );
}
