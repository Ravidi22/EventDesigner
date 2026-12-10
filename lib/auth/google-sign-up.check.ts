import assert from "node:assert/strict";
import { googleSignUpFields } from "./google-sign-up";

const studio = { kind: "studio", role: "owner", state: "active" };
assert.deepEqual(googleSignUpFields("/callback/:id"), studio);
assert.deepEqual(googleSignUpFields("/callback/google"), studio);
// Every other way in keeps the defaults: the email sign-up settles itself, nothing else creates.
for (const path of ["/sign-up/email", "/sign-in/social", "/callback", "/callback/google/extra", "", null, undefined]) {
  assert.equal(googleSignUpFields(path), null, String(path));
}
console.log("google-sign-up: ok");
