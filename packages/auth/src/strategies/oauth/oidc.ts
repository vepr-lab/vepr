import { createPublicKey, verify as cryptoVerify } from "node:crypto";
import { AppError } from "@vepr/core";
import type { ResolvedOAuthProvider } from "./providers.js";

const ALGORITHM_MAP: Record<string, string> = {
  RS256: "sha256",
  RS384: "sha384",
  RS512: "sha512",
  ES256: "sha256",
  ES384: "sha384",
  ES512: "sha512",
};

function decodeBase64Url(input: string): Buffer {
  return Buffer.from(input, "base64url");
}

function parseJwtPart(part: string): Record<string, any> {
  try {
    return JSON.parse(decodeBase64Url(part).toString("utf8"));
  } catch {
    throw AppError.BadRequest("Invalid ID token encoding");
  }
}

export interface VerifyIdTokenOptions {
  idToken: string;
  provider: ResolvedOAuthProvider;
  clientId: string;
  nonce?: string | null;
  fetchImpl?: typeof fetch;
  now?: Date;
  clockSkewSeconds?: number;
}

/**
 * Verifies an OIDC ID Token: signature against the provider's JWKS, issuer,
 * audience, expiration and nonce.
 */
export async function verifyIdToken(
  options: VerifyIdTokenOptions,
): Promise<Record<string, any>> {
  const { idToken, provider, clientId } = options;
  const parts = idToken.split(".");
  if (parts.length !== 3) {
    throw AppError.BadRequest("Malformed ID token");
  }
  const [headerPart, payloadPart, signaturePart] = parts;
  const header = parseJwtPart(headerPart);
  const payload = parseJwtPart(payloadPart);

  const alg = String(header.alg ?? "");
  if (alg === "none" || !ALGORITHM_MAP[alg]) {
    throw AppError.BadRequest(
      `Unsupported ID token algorithm: ${alg || "none"}`,
    );
  }
  if (!provider.jwksUri) {
    throw AppError.BadRequest("OIDC provider is missing jwksUri");
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (!fetchImpl) {
    throw new Error("[vepr:auth] No fetch implementation available");
  }
  const response = await fetchImpl(provider.jwksUri, {
    headers: { accept: "application/json" },
  });
  if (!response.ok) {
    throw AppError.BadRequest("Failed to fetch OIDC JWKS");
  }
  const jwks = (await response.json()) as { keys?: Array<Record<string, any>> };
  const keys = jwks.keys ?? [];
  const candidate = header.kid
    ? keys.find((key) => key.kid === header.kid)
    : keys.find((key) => key.alg === alg || key.use === "sig");
  if (!candidate) {
    throw AppError.BadRequest("No matching key found in OIDC JWKS");
  }

  let publicKey: ReturnType<typeof createPublicKey>;
  try {
    publicKey = createPublicKey({ key: candidate as any, format: "jwk" });
  } catch {
    throw AppError.BadRequest("Invalid JWK in OIDC JWKS");
  }

  const signingInput = Buffer.from(`${headerPart}.${payloadPart}`, "ascii");
  const signature = decodeBase64Url(signaturePart);
  const isEc = alg.startsWith("ES");
  const verified = isEc
    ? cryptoVerify(
        ALGORITHM_MAP[alg],
        signingInput,
        { key: publicKey, dsaEncoding: "ieee-p1363" },
        signature,
      )
    : cryptoVerify(ALGORITHM_MAP[alg], signingInput, publicKey, signature);

  if (!verified) {
    throw AppError.BadRequest("Invalid ID token signature");
  }

  const nowSeconds = Math.floor((options.now ?? new Date()).getTime() / 1000);
  const skew = options.clockSkewSeconds ?? 60;

  if (typeof payload.exp !== "number" || payload.exp < nowSeconds - skew) {
    throw AppError.BadRequest("ID token has expired");
  }
  if (typeof payload.nbf === "number" && payload.nbf > nowSeconds + skew) {
    throw AppError.BadRequest("ID token is not valid yet");
  }

  if (!provider.issuer || payload.iss !== provider.issuer) {
    throw AppError.BadRequest("ID token issuer mismatch");
  }

  const audience = payload.aud;
  const audienceMatches = Array.isArray(audience)
    ? audience.includes(clientId)
    : audience === clientId;
  if (!audienceMatches) {
    throw AppError.BadRequest("ID token audience mismatch");
  }
  if (
    Array.isArray(audience) &&
    audience.length > 1 &&
    payload.azp !== undefined &&
    payload.azp !== clientId
  ) {
    throw AppError.BadRequest("ID token authorized party mismatch");
  }

  if (options.nonce !== undefined && options.nonce !== null) {
    if (!payload.nonce || payload.nonce !== options.nonce) {
      throw AppError.BadRequest("ID token nonce mismatch");
    }
  }

  if (!payload.sub) {
    throw AppError.BadRequest("ID token is missing subject claim");
  }

  return payload;
}
