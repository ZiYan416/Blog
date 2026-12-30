import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  size?: "xs" | "sm" | "md" | "lg";
}

export function Logo({ className, size = "md" }: LogoProps) {
  const sizes = { xs: "size-5", sm: "size-6", md: "size-8", lg: "size-12" };
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      fill="currentColor"
      className={cn("shrink-0 text-black dark:text-white", sizes[size], className)}
    >
      <path fillRule="evenodd" d="M2 50 50 2 73 25Q52 38 51 61Q72 50 91 57L50 98ZM80 32 98 50Q82 44 62 48Q68 37 80 32ZM18 49 47 20 52 25 23 54ZM29 60 42 47 47 52 34 65Z" />
    </svg>
  );
}
