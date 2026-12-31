import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "cn";
import type * as React from "react";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-lg border-2 border-[#181818] bg-[#f7f3ea] px-3.5 py-2 text-sm font-medium text-[#181818] shadow-[3px_3px_0px_0px_#181818] transition-all outline-none placeholder:text-neutral-600 focus-visible:bg-[#f4b400]/25 disabled:pointer-events-none disabled:opacity-50 dark:border-[#efe9dd] dark:bg-[#1d1d1b] dark:text-[#efe9dd] dark:shadow-[3px_3px_0px_0px_#efe9dd] dark:placeholder:text-neutral-400",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
