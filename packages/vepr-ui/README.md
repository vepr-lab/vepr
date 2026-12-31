# @vepr/ui

Vepr UI component library built on `@base-ui/react`, Tailwind CSS v4, and `class-variance-authority` with a Bauhaus-inspired theme.

## Key features

- **60+ accessible UI components**: Covers layout, forms, navigation, overlays, data display, feedback, charts, code blocks, and conversational AI interfaces.
- **Bauhaus design tokens**: Includes `globals.css` with light and dark CSS custom properties (`#efe9dd`, `#f7f3ea`, `#181818`, `#d92b1b`, `#f4b400`, `#1446a0`).
- **Tree-shakeable subpath exports**: Import from `@vepr/ui`, `@vepr/ui/components/*`, `@vepr/ui/components/ui/*`, `@vepr/ui/hooks/*`, or `@vepr/ui/lib/*`.
- **Syntax highlighting with Shiki**: Lazy-loads Shiki themes and languages for `CodeBlock`, `useHighlightedCode`, and `highlightCode`.

## Installation and peer dependencies

Install `@vepr/ui` and ensure React 19 is installed in your application:

```bash
bun add @vepr/ui
```

### Peer dependencies

| Package | Version |
| --- | --- |
| `react` | `^19` |
| `react-dom` | `^19` |

## Package exports

| Subpath | Target | Description |
| --- | --- | --- |
| `@vepr/ui` | `./dist/index.js` | Re-exports all UI components, hooks, and highlighter utilities |
| `@vepr/ui/components/*` | `./dist/components/ui/*.js` | Direct access to individual component modules |
| `@vepr/ui/components/ui/*` | `./dist/components/ui/*.js` | Shadcn-compatible path alias to individual component modules |
| `@vepr/ui/hooks/*` | `./dist/hooks/*.js` | Individual hook modules (`use-mobile`, `use-highlighted-code`) |
| `@vepr/ui/lib/*` | `./dist/lib/*.js` | Individual library utilities (`highlighter`) |
| `@vepr/ui/globals.css` | `./dist/globals.css` | Theme variables, Tailwind v4 `@theme inline` tokens, and base layer styles |

## Styles setup

Import `@vepr/ui/globals.css` in your application's root stylesheet or layout:

```css
@import "@vepr/ui/globals.css";
```

`globals.css` imports `tw-animate-css` and `shadcn/tailwind.css`, defines the `.dark` custom variant, and configures `:root` and `.dark` CSS variables (`--background`, `--foreground`, `--card`, `--popover`, `--primary`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`, `--input`, `--ring`, `--chart-1` through `--chart-5`, `--sidebar-*`, and `--radius`).

## API reference

### Hooks (`@vepr/ui/hooks/*`)

| Hook | Signature | Description |
| --- | --- | --- |
| `useIsMobile()` | `useIsMobile(): boolean` | Subscribes to `window.matchMedia("(max-width: 767px)")` and returns whether the viewport is below `768px` |
| `useHighlightedCode()` | `useHighlightedCode(value: string, language: string): React.ReactNode[]` | Incrementally highlights code lines with Shiki as `value` streams or updates, returning plain text lines until the highlighter finishes loading |

### Highlighter utilities (`@vepr/ui/lib/highlighter`)

| Export | Signature | Description |
| --- | --- | --- |
| `loadHighlighter()` | `loadHighlighter(language: string)` | Lazily initializes `shiki/core` with `github-light` and `github-dark` themes and loads the requested language (`bash`, `css`, `diff`, `html`, `javascript`, `json`, `jsx`, `markdown`, `python`, `sql`, `tsx`, `typescript`, `yaml`, `ansi`, plus common aliases such as `js`, `ts`, `py`, `sh`, `md`, `yml`) |
| `highlightCode()` | `highlightCode(code: string, language: string): Promise<React.ReactNode[] \| null>` | Highlights a complete code string and returns an array of React nodes per line, or `null` if the language is unsupported |

### UI components

#### Actions and inputs

| Module | Exports |
| --- | --- |
| `button` | `Button`, `buttonVariants` |
| `button-variants` | `buttonVariants` (`variant`: `default`, `outline`, `secondary`, `ghost`, `destructive`, `link`; `size`: `default`, `xs`, `sm`, `lg`, `icon`, `icon-xs`, `icon-sm`, `icon-lg`) |
| `button-group` | `ButtonGroup`, `ButtonGroupSeparator`, `ButtonGroupText`, `buttonGroupVariants` |
| `checkbox` | `Checkbox` |
| `combobox` | `Combobox`, `ComboboxChip`, `ComboboxChips`, `ComboboxChipsInput`, `ComboboxCollection`, `ComboboxContent`, `ComboboxEmpty`, `ComboboxGroup`, `ComboboxInput`, `ComboboxItem`, `ComboboxLabel`, `ComboboxList`, `ComboboxSeparator`, `ComboboxTrigger`, `ComboboxValue`, `useComboboxAnchor` |
| `field` | `Field`, `FieldContent`, `FieldDescription`, `FieldError`, `FieldGroup`, `FieldLabel`, `FieldLegend`, `FieldSeparator`, `FieldSet`, `FieldTitle` |
| `input` | `Input` |
| `input-group` | `InputGroup`, `InputGroupAddon`, `InputGroupButton`, `InputGroupInput`, `InputGroupText`, `InputGroupTextarea` |
| `input-otp` | `InputOTP`, `InputOTPGroup`, `InputOTPSeparator`, `InputOTPSlot` |
| `label` | `Label` |
| `native-select` | `NativeSelect`, `NativeSelectOptGroup`, `NativeSelectOption` |
| `radio-group` | `RadioGroup`, `RadioGroupItem` |
| `select` | `Select`, `SelectContent`, `SelectGroup`, `SelectItem`, `SelectLabel`, `SelectScrollDownButton`, `SelectScrollUpButton`, `SelectSeparator`, `SelectTrigger`, `SelectValue` |
| `slider` | `Slider` |
| `switch` | `Switch` |
| `textarea` | `Textarea` |
| `toggle` | `Toggle`, `toggleVariants` |
| `toggle-group` | `ToggleGroup`, `ToggleGroupItem` |

#### Layout and navigation

| Module | Exports |
| --- | --- |
| `accordion` | `Accordion`, `AccordionContent`, `AccordionItem`, `AccordionTrigger` |
| `aspect-ratio` | `AspectRatio` |
| `breadcrumb` | `Breadcrumb`, `BreadcrumbEllipsis`, `BreadcrumbItem`, `BreadcrumbLink`, `BreadcrumbList`, `BreadcrumbPage`, `BreadcrumbSeparator` |
| `card` | `Card`, `CardAction`, `CardContent`, `CardDescription`, `CardFooter`, `CardHeader`, `CardTitle` |
| `carousel` | `Carousel`, `CarouselApi`, `CarouselContent`, `CarouselItem`, `CarouselNext`, `CarouselPrevious`, `useCarousel` |
| `collapsible` | `Collapsible`, `CollapsibleContent`, `CollapsibleTrigger` |
| `direction` | `DirectionProvider`, `useDirection` |
| `menubar` | `Menubar`, `MenubarCheckboxItem`, `MenubarContent`, `MenubarGroup`, `MenubarItem`, `MenubarLabel`, `MenubarMenu`, `MenubarPortal`, `MenubarRadioGroup`, `MenubarRadioItem`, `MenubarSeparator`, `MenubarShortcut`, `MenubarSub`, `MenubarSubContent`, `MenubarSubTrigger`, `MenubarTrigger` |
| `navigation-menu` | `NavigationMenu`, `NavigationMenuContent`, `NavigationMenuIndicator`, `NavigationMenuItem`, `NavigationMenuLink`, `NavigationMenuList`, `NavigationMenuPositioner`, `NavigationMenuTrigger`, `navigationMenuTriggerStyle` |
| `pagination` | `Pagination`, `PaginationContent`, `PaginationEllipsis`, `PaginationItem`, `PaginationLink`, `PaginationNext`, `PaginationPrevious` |
| `resizable` | `ResizableHandle`, `ResizablePanel`, `ResizablePanelGroup` |
| `scroll-area` | `ScrollArea`, `ScrollBar` |
| `separator` | `Separator` |
| `sidebar` | `Sidebar`, `SidebarContent`, `SidebarFooter`, `SidebarGroup`, `SidebarGroupAction`, `SidebarGroupContent`, `SidebarGroupLabel`, `SidebarHeader`, `SidebarInput`, `SidebarInset`, `SidebarMenu`, `SidebarMenuAction`, `SidebarMenuBadge`, `SidebarMenuButton`, `SidebarMenuItem`, `SidebarMenuSkeleton`, `SidebarMenuSub`, `SidebarMenuSubButton`, `SidebarMenuSubItem`, `SidebarProvider`, `SidebarRail`, `SidebarSeparator`, `SidebarTrigger`, `useSidebar` |
| `tabs` | `Tabs`, `TabsContent`, `TabsList`, `TabsTrigger`, `tabsListVariants` |

#### Overlays and menus

| Module | Exports |
| --- | --- |
| `alert-dialog` | `AlertDialog`, `AlertDialogAction`, `AlertDialogCancel`, `AlertDialogContent`, `AlertDialogDescription`, `AlertDialogFooter`, `AlertDialogHeader`, `AlertDialogMedia`, `AlertDialogOverlay`, `AlertDialogPortal`, `AlertDialogTitle`, `AlertDialogTrigger` |
| `command` | `Command`, `CommandDialog`, `CommandEmpty`, `CommandGroup`, `CommandInput`, `CommandItem`, `CommandList`, `CommandSeparator`, `CommandShortcut` |
| `context-menu` | `ContextMenu`, `ContextMenuCheckboxItem`, `ContextMenuContent`, `ContextMenuGroup`, `ContextMenuItem`, `ContextMenuLabel`, `ContextMenuPortal`, `ContextMenuRadioGroup`, `ContextMenuRadioItem`, `ContextMenuSeparator`, `ContextMenuShortcut`, `ContextMenuSub`, `ContextMenuSubContent`, `ContextMenuSubTrigger`, `ContextMenuTrigger` |
| `dialog` | `Dialog`, `DialogClose`, `DialogContent`, `DialogDescription`, `DialogFooter`, `DialogHeader`, `DialogOverlay`, `DialogPortal`, `DialogTitle`, `DialogTrigger` |
| `drawer` | `Drawer`, `DrawerClose`, `DrawerContent`, `DrawerDescription`, `DrawerFooter`, `DrawerHeader`, `DrawerOverlay`, `DrawerPortal`, `DrawerSwipeHandle`, `DrawerTitle`, `DrawerTrigger` |
| `dropdown-menu` | `DropdownMenu`, `DropdownMenuCheckboxItem`, `DropdownMenuContent`, `DropdownMenuGroup`, `DropdownMenuItem`, `DropdownMenuLabel`, `DropdownMenuPortal`, `DropdownMenuRadioGroup`, `DropdownMenuRadioItem`, `DropdownMenuSeparator`, `DropdownMenuShortcut`, `DropdownMenuSub`, `DropdownMenuSubContent`, `DropdownMenuSubTrigger`, `DropdownMenuTrigger` |
| `hover-card` | `HoverCard`, `HoverCardContent`, `HoverCardTrigger` |
| `popover` | `Popover`, `PopoverContent`, `PopoverDescription`, `PopoverHeader`, `PopoverTitle`, `PopoverTrigger` |
| `sheet` | `Sheet`, `SheetClose`, `SheetContent`, `SheetDescription`, `SheetFooter`, `SheetHeader`, `SheetTitle`, `SheetTrigger` |
| `tooltip` | `Tooltip`, `TooltipContent`, `TooltipProvider`, `TooltipTrigger` |

#### Data display and feedback

| Module | Exports |
| --- | --- |
| `alert` | `Alert`, `AlertAction`, `AlertDescription`, `AlertTitle` |
| `avatar` | `Avatar`, `AvatarBadge`, `AvatarFallback`, `AvatarGroup`, `AvatarGroupCount`, `AvatarImage` |
| `badge` | `Badge`, `badgeVariants` (`variant`: `default`, `secondary`, `destructive`, `outline`, `ghost`, `link`) |
| `calendar` | `Calendar`, `CalendarDayButton` |
| `chart` | `ChartConfig`, `ChartContainer`, `ChartLegend`, `ChartLegendContent`, `ChartStyle`, `ChartTooltip`, `ChartTooltipContent` |
| `code-block` | `CodeBlock`, `CodeBlockActions`, `CodeBlockContent`, `CodeBlockCopyButton`, `CodeBlockFooter`, `CodeBlockHeader`, `CodeBlockLine`, `CodeBlockTitle` |
| `empty` | `Empty`, `EmptyContent`, `EmptyDescription`, `EmptyHeader`, `EmptyMedia`, `EmptyTitle` |
| `item` | `Item`, `ItemActions`, `ItemContent`, `ItemDescription`, `ItemFooter`, `ItemGroup`, `ItemHeader`, `ItemMedia`, `ItemSeparator`, `ItemTitle` |
| `kbd` | `Kbd`, `KbdGroup` |
| `marker` | `Marker`, `MarkerContent`, `MarkerIcon`, `markerVariants` |
| `progress` | `Progress`, `ProgressIndicator`, `ProgressLabel`, `ProgressTrack`, `ProgressValue` |
| `skeleton` | `Skeleton` |
| `spinner` | `Spinner` |
| `table` | `Table`, `TableBody`, `TableCaption`, `TableCell`, `TableFooter`, `TableHead`, `TableHeader`, `TableRow` |
| `toast` | `createToastManager`, `Toast`, `ToastAction`, `ToastClose`, `ToastContent`, `ToastDescription`, `Toaster`, `ToastPortal`, `ToastProvider`, `ToastTitle`, `ToastViewport`, `toast`, `useToastManager` |

#### Conversational and workflow components

| Module | Exports |
| --- | --- |
| `attachment` | `Attachment`, `AttachmentAction`, `AttachmentActions`, `AttachmentContent`, `AttachmentDescription`, `AttachmentGroup`, `AttachmentMedia`, `AttachmentTitle`, `AttachmentTrigger` |
| `bubble` | `Bubble`, `BubbleContent`, `BubbleGroup`, `BubbleReactions` |
| `message` | `Message`, `MessageAvatar`, `MessageContent`, `MessageFooter`, `MessageGroup`, `MessageHeader` |
| `message-scroller` | `MessageScroller`, `MessageScrollerButton`, `MessageScrollerContent`, `MessageScrollerItem`, `MessageScrollerProvider`, `MessageScrollerViewport`, `useMessageScroller`, `useMessageScrollerScrollable`, `useMessageScrollerVisibility` |
| `questionnaire` | `Questionnaire`, `QuestionnaireActions`, `QuestionnaireChoice`, `QuestionnaireChoiceDescription`, `QuestionnaireChoices`, `QuestionnaireDescription`, `QuestionnaireError`, `QuestionnaireInput`, `QuestionnaireItem`, `QuestionnaireNext`, `QuestionnairePrevious`, `QuestionnaireProgress`, `QuestionnaireSkip`, `QuestionnaireSubmit`, `QuestionnaireTitle` |
| `trace` | `Trace`, `TraceCollapsible`, `TraceCollapsibleContent`, `TraceCollapsibleTrigger`, `TraceDescription`, `TraceIcon`, `TraceLine`, `TraceTitle` |

## Usage examples

### Using core components

```tsx
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@vepr/ui";

export function ExampleCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Deployment</CardTitle>
        <Badge variant="secondary">Ready</Badge>
      </CardHeader>
      <CardContent>
        <Button variant="default" size="sm">
          Deploy
        </Button>
      </CardContent>
    </Card>
  );
}
```

### Toast notifications

```tsx
import { Button, Toaster, toast } from "@vepr/ui";

export function NotificationsDemo() {
  return (
    <>
      <Button
        onClick={() =>
          toast.add({
            title: "Saved",
            description: "Your changes have been stored.",
          })
        }
      >
        Save
      </Button>
      <Toaster />
    </>
  );
}
```

### Syntax-highlighted code block

```tsx
import {
  CodeBlock,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
  useHighlightedCode,
} from "@vepr/ui";

export function CodePreview({ code }: { code: string }) {
  const lines = useHighlightedCode(code, "typescript");

  return (
    <CodeBlock>
      <CodeBlockHeader>
        <CodeBlockTitle>example.ts</CodeBlockTitle>
        <CodeBlockCopyButton value={code} />
      </CodeBlockHeader>
      <CodeBlockContent>
        {lines.map((line, index) => (
          <CodeBlockLine key={index}>{line}</CodeBlockLine>
        ))}
      </CodeBlockContent>
    </CodeBlock>
  );
}
```
