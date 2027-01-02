"use client";

import { startAuthentication } from "@simplewebauthn/browser";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { verifyMfaChallengeAction } from "@/app/actions/articles";
import {
  beginPasskeyAuthenticationAction,
  finishPasskeyAuthenticationAction,
  getEnabledMfaDriversAction,
} from "@/app/actions/mfa";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

interface MfaDialogContextValue {
  requestMfa: (challengeId: string) => Promise<boolean>;
}

const MfaDialogContext = createContext<MfaDialogContextValue | null>(null);

export function useMfaDialog() {
  const ctx = useContext(MfaDialogContext);
  if (!ctx) throw new Error("MfaDialogProvider missing");
  return ctx;
}

export function MfaDialogProvider({ children }: { children: ReactNode }) {
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [passkeyPending, setPasskeyPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drivers, setDrivers] = useState<string[] | null>(null);
  const [resolver, setResolver] = useState<((ok: boolean) => void) | null>(
    null,
  );

  useEffect(() => {
    getEnabledMfaDriversAction().then((res) => {
      if (res.drivers) setDrivers(res.drivers);
    });
  }, []);

  const requestMfa = useCallback((id: string) => {
    return new Promise<boolean>((resolve) => {
      setChallengeId(id);
      setCode("");
      setError(null);
      setResolver(() => resolve);
    });
  }, []);

  async function handleVerify() {
    if (!challengeId) return;
    setVerifying(true);
    setError(null);
    const res = await verifyMfaChallengeAction(challengeId, code);
    setVerifying(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    resolver?.(true);
    setChallengeId(null);
    setResolver(null);
  }

  async function handlePasskey() {
    setPasskeyPending(true);
    setError(null);
    try {
      const begin = await beginPasskeyAuthenticationAction("delete_article");
      if (begin.error || !begin.options || !begin.challengeId) {
        setError(begin.error ?? "Failed to begin passkey authentication.");
        return;
      }
      const authResp = await startAuthentication(begin.options);
      const finish = await finishPasskeyAuthenticationAction(
        begin.challengeId,
        authResp,
      );
      if (finish.error) {
        setError(finish.error);
        return;
      }
      resolver?.(true);
      setChallengeId(null);
      setResolver(null);
    } catch (err: any) {
      setError(err?.message ?? "Passkey verification failed.");
    } finally {
      setPasskeyPending(false);
    }
  }

  function handleCancel() {
    resolver?.(false);
    setChallengeId(null);
    setResolver(null);
  }

  return (
    <MfaDialogContext.Provider value={{ requestMfa }}>
      {children}
      <Dialog open={!!challengeId} onOpenChange={(o) => !o && handleCancel()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>MFA verification</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Verify your identity to continue.
          </p>
          {drivers?.includes("passkey") ? (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={handlePasskey}
              disabled={passkeyPending}
            >
              {passkeyPending ? "Verifying passkey..." : "Use passkey"}
            </Button>
          ) : null}
          {drivers?.includes("totp") ? (
            <div className="space-y-2">
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="123456"
              />
              <Button
                type="button"
                className="w-full"
                onClick={handleVerify}
                disabled={verifying}
              >
                {verifying ? "Verifying..." : "Verify with TOTP"}
              </Button>
            </div>
          ) : null}
          {drivers && drivers.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No MFA methods are enabled.
            </p>
          ) : null}
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
        </DialogContent>
      </Dialog>
    </MfaDialogContext.Provider>
  );
}
