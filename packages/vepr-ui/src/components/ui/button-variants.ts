import { cva } from "class-variance-authority";

export const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border-2 border-[#181818] font-runde text-sm font-bold whitespace-nowrap transition-all duration-100 outline-none select-none focus-visible:ring-2 focus-visible:ring-[#181818] disabled:pointer-events-none disabled:opacity-50 dark:border-[#efe9dd] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-[#d92b1b] text-[#f7f3ea] shadow-[4px_4px_0px_0px_#181818] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[5px_5px_0px_0px_#181818] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none dark:shadow-[4px_4px_0px_0px_#efe9dd]",
        outline:
          "bg-[#f7f3ea] text-[#181818] shadow-[4px_4px_0px_0px_#181818] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#f4b400] hover:shadow-[5px_5px_0px_0px_#181818] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none dark:bg-[#1d1d1b] dark:text-[#efe9dd] dark:shadow-[4px_4px_0px_0px_#efe9dd] dark:hover:bg-[#1446a0]",
        secondary:
          "bg-[#181818] text-[#efe9dd] shadow-[4px_4px_0px_0px_#f4b400] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#1446a0] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none dark:bg-[#f4b400] dark:text-[#181818] dark:shadow-[4px_4px_0px_0px_#efe9dd]",
        ghost:
          "border-transparent shadow-none hover:border-[#181818] hover:bg-[#e5decb] dark:hover:border-[#efe9dd] dark:hover:bg-[#262522]",
        destructive:
          "bg-[#d92b1b] text-[#f7f3ea] shadow-[4px_4px_0px_0px_#181818]",
        link: "border-transparent shadow-none text-[#181818] underline-offset-4 hover:underline dark:text-[#f4b400]",
      },
      size: {
        default: "h-10 gap-2 px-5",
        xs: "h-7 gap-1 rounded-md px-2.5 text-xs",
        sm: "h-9 gap-1.5 rounded-md px-3.5 text-xs",
        lg: "h-12 gap-2 px-6 text-sm",
        icon: "size-10",
        "icon-xs": "size-7 rounded-md",
        "icon-sm": "size-9 rounded-md",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);
