"use client";

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { cn } from "cn";
import { CheckIcon } from "lucide-react";

function Checkbox({ className, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer relative flex size-4.5 shrink-0 items-center justify-center rounded-md border-2 border-[#181818] bg-card shadow-[2px_2px_0px_0px_#181818] transition-all outline-none group-has-disabled/field:opacity-50 after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:ring-2 focus-visible:ring-[#f4b400] disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-[#d92b1b] data-checked:bg-[#f4b400] data-checked:text-[#181818] dark:border-[#efe9dd] dark:shadow-[2px_2px_0px_0px_#efe9dd] dark:data-checked:border-[#efe9dd] dark:data-checked:bg-[#f4b400] dark:data-checked:text-[#181818]",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none [&>svg]:size-3.5"
      >
        <CheckIcon />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
