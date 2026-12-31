import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "cn";

const badgeVariants = cva(
  "group/badge inline-flex w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-full border-2 border-[#181818] px-3 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider whitespace-nowrap transition-colors dark:border-[#efe9dd] [&>svg]:pointer-events-none [&>svg]:size-3.5!",
  {
    variants: {
      variant: {
        default:
          "bg-[#d92b1b] text-[#f7f3ea] shadow-[2px_2px_0px_0px_#181818] dark:shadow-[2px_2px_0px_0px_#efe9dd]",
        secondary:
          "bg-[#f4b400] text-[#181818] shadow-[2px_2px_0px_0px_#181818] dark:shadow-[2px_2px_0px_0px_#efe9dd]",
        destructive:
          "bg-[#d92b1b] text-[#f7f3ea] shadow-[2px_2px_0px_0px_#181818]",
        outline:
          "bg-[#f7f3ea] text-[#181818] shadow-[2px_2px_0px_0px_#181818] dark:bg-[#1d1d1b] dark:text-[#efe9dd] dark:shadow-[2px_2px_0px_0px_#efe9dd]",
        ghost: "border-transparent bg-transparent text-foreground",
        link: "border-transparent text-foreground underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props,
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  });
}

export { Badge, badgeVariants };
