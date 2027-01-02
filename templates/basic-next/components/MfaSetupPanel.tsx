"use client";

import { startRegistration } from "@simplewebauthn/browser";
import Image from "next/image";
import { useActionState, useEffect, useState } from "react";
import {
  beginPasskeyRegistrationAction,
  enrollTotpAction,
  finishPasskeyRegistrationAction,
  getEnabledMfaDriversAction,
  verifyEnrollmentAction,
} from "@/app/actions/mfa";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function MfaSetupPanel() {
  const [enrollState, enrollAction, enrollPending] = useActionState(
    async () => enrollTotpAction(),
    {},
  );
  const [verifyState, verifyAction, verifyPending] = useActionState(
    verifyEnrollmentAction,
    {},
  );

  const [passkeyStatus, setPasskeyStatus] = useState<string | null>(null);
  const [passkeyPending, setPasskeyPending] = useState(false);
  const [drivers, setDrivers] = useState<string[] | null>(null);

  useEffect(() => {
    getEnabledMfaDriversAction().then((res) => {
      if (res.drivers) setDrivers(res.drivers);
    });
  }, []);

  async function handlePasskeyRegister() {
    setPasskeyPending(true);
    setPasskeyStatus(null);
    try {
      const begin = await beginPasskeyRegistrationAction();
      if (begin.error || !begin.options || !begin.challengeId) {
        setPasskeyStatus(begin.error ?? "Failed to begin registration.");
        return;
      }
      const attResp = await startRegistration(begin.options);
      const finish = await finishPasskeyRegistrationAction(
        begin.challengeId,
        attResp,
      );
      if (finish.error) {
        setPasskeyStatus(finish.error);
        return;
      }
      setPasskeyStatus(finish.success ?? "Passkey registered.");
    } catch (err: any) {
      setPasskeyStatus(err?.message ?? "Passkey registration failed.");
    } finally {
      setPasskeyPending(false);
    }
  }

  return (
    <div className="space-y-6">
      {(!drivers || drivers.includes("totp")) && (
        <section className="space-y-2">
          <h2 className="text-lg font-medium">TOTP</h2>
          <form action={enrollAction} className="mt-2">
            <Button type="submit" disabled={enrollPending}>
              {enrollPending ? "Creating..." : "Create TOTP factor"}
            </Button>
          </form>

          {enrollState.error ? (
            <p className="mt-2 text-red-600">{enrollState.error}</p>
          ) : null}
          {enrollState.secret ? (
            <div className="mt-4 space-y-2">
              {enrollState.qrCode ? (
                <Image
                  src={enrollState.qrCode}
                  alt="TOTP QR code"
                  width={192}
                  height={192}
                  className="h-48 w-48"
                />
              ) : null}
              <p className="text-sm">
                Secret (show once): {enrollState.secret}
              </p>
              <p className="break-all text-xs text-zinc-500">
                {enrollState.uri}
              </p>

              <form action={verifyAction} className="mt-4 flex flex-col gap-2">
                <input
                  type="hidden"
                  name="factorId"
                  value={enrollState.factorId}
                />
                <Input name="code" placeholder="123456" />
                <Button type="submit" disabled={verifyPending}>
                  {verifyPending ? "Verifying..." : "Verify enrollment"}
                </Button>
              </form>
            </div>
          ) : null}

          {verifyState.error ? (
            <p className="mt-2 text-red-600">{verifyState.error}</p>
          ) : null}
          {verifyState.success ? (
            <p className="mt-2 text-green-600">{verifyState.success}</p>
          ) : null}
        </section>
      )}

      {(!drivers || drivers.includes("passkey")) && (
        <section className="space-y-2">
          <h2 className="text-lg font-medium">Passkey</h2>
          <Button
            type="button"
            onClick={handlePasskeyRegister}
            disabled={passkeyPending}
          >
            {passkeyPending ? "Registering..." : "Register passkey"}
          </Button>
          {passkeyStatus ? (
            <p className="mt-2 text-sm">{passkeyStatus}</p>
          ) : null}
        </section>
      )}
      {drivers && drivers.length === 0 ? (
        <p className="text-sm text-zinc-500">No MFA methods are enabled.</p>
      ) : null}
    </div>
  );
}
