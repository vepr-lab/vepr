import { getCurrentSession } from "@vepr/auth";
import { rbacContext } from "@vepr/rbac";
import { connection } from "next/server";
import { Suspense } from "react";
import { bootstrap } from "@/lib/vepr";

async function RbacContent() {
  await connection();
  await bootstrap();
  const { user } = await getCurrentSession();
  const rbac = rbacContext().rbac;
  const roles = await rbac.getRoles();

  return (
    <div className="mx-auto max-w-xl p-6">
      <h1 className="text-2xl font-semibold">RBAC</h1>
      <p className="mt-2 text-sm text-zinc-600">
        Signed in as: {user?.email ?? "anonymous"}
      </p>
      <ul className="mt-4 space-y-2">
        {roles.map((role) => (
          <li key={role.id} className="rounded border p-3">
            <span className="font-medium">{role.name}</span>
            {role.description ? (
              <span className="ml-2 text-sm text-zinc-500">
                {role.description}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function RbacPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <RbacContent />
    </Suspense>
  );
}
