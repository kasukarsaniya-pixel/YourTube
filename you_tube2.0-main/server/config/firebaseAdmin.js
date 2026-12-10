
import { createRemoteJWKSet, jwtVerify } from "jose";

const projectId = "yourtube-11a6b";

const firebaseJwks = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  )
);

export const verifyFirebaseToken = async (token) => {
  const { payload } = await jwtVerify(token, firebaseJwks, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
  });

  if (payload.firebase?.sign_in_provider === undefined) {
    throw new Error("Invalid Firebase authentication token");
  }

  return payload;
};
