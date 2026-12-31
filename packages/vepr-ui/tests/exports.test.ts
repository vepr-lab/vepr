import { describe, expect, it } from "vitest";
import {
  Badge,
  Button,
  buttonVariants,
  Card,
  Drawer,
  Input,
} from "../src/index";

describe("@vepr/ui exports", () => {
  it("exports core UI components", () => {
    expect(Button).toBeDefined();
    expect(Badge).toBeDefined();
    expect(Card).toBeDefined();
    expect(Drawer).toBeDefined();
    expect(Input).toBeDefined();
  });

  it("generates Bauhaus button variant classes", () => {
    const defaultClasses = buttonVariants();
    expect(defaultClasses).toContain("bg-[#d92b1b]");

    const outlineSmClasses = buttonVariants({
      variant: "outline",
      size: "sm",
    });
    expect(outlineSmClasses).toContain("bg-[#f7f3ea]");
    expect(outlineSmClasses).toContain("h-9");
  });
});
