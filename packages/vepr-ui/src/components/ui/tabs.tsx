"use client";

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: TabsPrimitive.Root.Props) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      data-orientation={orientation}
      className={cn(
        "group/tabs flex gap-2 data-horizontal:flex-col",
        className,
      )}
      {...props}
    />
  );
}

const tabsListVariants = cva(
  "group/tabs-list inline-flex w-fit flex-wrap items-center justify-center gap-1 rounded-xl border-2 border-[#181818] bg-[#efe9dd] p-1 shadow-[3px_3px_0px_0px_#181818] dark:border-[#efe9dd] dark:bg-[#1d1d1b] dark:shadow-[3px_3px_0px_0px_#efe9dd]",
  {
    variants: {
      variant: {
        default: "bg-[#efe9dd] dark:bg-[#1d1d1b]",
        line: "gap-1 border-0 border-b-2 border-[#181818] bg-transparent p-0",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function TabsList({
  className,
  variant = "default",
  ...props
}: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        "relative inline-flex items-center justify-center gap-1.5 rounded-lg border-2 border-transparent px-3.5 py-1.5 font-mono text-xs font-bold uppercase tracking-wider whitespace-nowrap text-foreground/75 transition-all hover:text-foreground focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 data-active:border-[#181818] data-active:bg-[#f4b400] data-active:text-[#181818] data-active:shadow-[2px_2px_0px_0px_#181818] dark:data-active:border-[#efe9dd]",
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn("flex-1 text-sm outline-none", className)}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger, tabsListVariants };
