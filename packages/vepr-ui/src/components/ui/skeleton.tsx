import { cn } from "cn";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "animate-pulse rounded-xl border-2 border-[#181818]/20 bg-muted dark:border-[#efe9dd]/20",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
