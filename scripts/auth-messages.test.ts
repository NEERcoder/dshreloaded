import test from "node:test";
import assert from "node:assert/strict";
import { accountStatus, existingAccount, friendlyAuthError, publicAuthResponse } from "../src/lib/authErrors.ts";

test("login never distinguishes bad credentials, missing or unconfirmed users", () => {
  const expected = friendlyAuthError("Invalid login credentials");
  for (const error of ["User not found", "Email not confirmed", "Phone not confirmed",
    {code:"invalid_credentials"}, {code:"user_banned"}, new Error("Invalid email or password")]) {
    assert.equal(accountStatus(error),true);
    assert.equal(friendlyAuthError(error,"login"),expected);
    assert.equal(friendlyAuthError(error,"phone"),expected);
  }
  assert.equal(existingAccount({code:"email_exists"}),true);
  assert.equal(existingAccount("Phone number already registered"),true);
  assert.equal(accountStatus("Signups not allowed for otp"),true);
  assert.equal(accountStatus("Too many requests"),false);
  assert.match(friendlyAuthError("Failed to fetch"), /connection/);
  assert.doesNotMatch(friendlyAuthError({message:"private provider reply"}),/private provider reply/);
});

test("fast public auth results and exceptions share the same display delay", async () => {
  const start = performance.now();
  const values = await Promise.allSettled([Promise.resolve(1),Promise.reject(new Error("offline"))].map(publicAuthResponse));
  assert.ok(performance.now()-start >= 425);
  assert.equal(values[0].status,"fulfilled");
  assert.equal(values[1].status,"rejected");
});
