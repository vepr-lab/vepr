import { cn } from "cn";
import type * as React from "react";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-xl border-2 border-[#181818] bg-card px-3 py-2 text-base font-medium shadow-[3px_3px_0px_0px_#181818] transition-all outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-[#f4b400] disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-[#d92b1b] md:text-sm dark:border-[#efe9dd] dark:shadow-[3px_3px_0px_0px_#efe9dd]",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
