"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useState,
} from "react";
import { MfaSetupPanel } from "@/components/MfaSetupPanel";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface MfaSetupContextValue {
  openSetup: () => void;
}

const MfaSetupContext = createContext<MfaSetupContextValue | null>(null);

export function useMfaSetup() {
  const ctx = useContext(MfaSetupContext);
  if (!ctx) throw new Error("MfaSetupDialogProvider missing");
  return ctx;
}

export function MfaSetupDialogProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openSetup = useCallback(() => setOpen(true), []);

  return (
    <MfaSetupContext.Provider value={{ openSetup }}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>MFA setup</DialogTitle>
          </DialogHeader>
          <MfaSetupPanel />
        </DialogContent>
      </Dialog>
    </MfaSetupContext.Provider>
  );
}
