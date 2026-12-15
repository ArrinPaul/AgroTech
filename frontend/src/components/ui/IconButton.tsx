import type { ButtonHTMLAttributes, ReactNode } from "react";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: "ghost" | "secondary" | "danger";
  size?: "sm" | "md";
  children: ReactNode;
}

const VARIANT_CLASS = {
  ghost: "btn-ghost",
  secondary: "btn-secondary",
  danger: "btn-danger",
};

const SIZE_CLASS = {
  sm: "p-1.5",
  md: "p-2",
};

export function IconButton({
  label,
  variant = "ghost",
  size = "sm",
  className = "",
  type = "button",
  children,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`btn ${VARIANT_CLASS[variant]} ${SIZE_CLASS[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
