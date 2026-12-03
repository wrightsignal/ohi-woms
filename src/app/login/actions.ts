"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type LoginState = {
  step: "email" | "code";
  email?: string;
  error?: string;
};

const emailSchema = z.email().trim().toLowerCase();
/** Supabase's answers for "that email has no account" when sign-up is off. */
const UNKNOWN_USER_CODES = new Set(["otp_disabled", "signup_disabled", "user_not_found"]);

const codeSchema =z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from the email.");

/**
 * One action drives both steps of sign-in:
 *   intent=send   -> email a 6-digit code (and link)
 *   intent=verify -> check the code and sign in
 *   intent=reset  -> back to the email step
 */
export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const intent = formData.get("intent");

  if (intent === "reset") return { step: "email" };

  const parsedEmail = emailSchema.safeParse(formData.get("email"));
  if (!parsedEmail.success) {
    return { step: "email", error: "Enter a valid email address." };
  }
  const email = parsedEmail.data;
  const supabase = await createClient();

  if (intent === "send") {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      // Sign-up is off: only users an admin has added can get a code.
      options: { shouldCreateUser: false },
    });

    if (error && !UNKNOWN_USER_CODES.has(error.code ?? "")) {
      if (error.status === 429) {
        return { step: "email", email, error: "Too many attempts. Wait a minute and try again." };
      }
      console.error("Sign-in code failed to send", error.status, error.code, error.message);
      return { step: "email", email, error: "Couldn't send a sign-in code right now. Try again in a minute." };
    }
    // "No such user" gets the same answer as success, so the form can't be used
    // to find out who works at OHI.
    return { step: "code", email };
  }

  if (intent === "verify") {
    const parsedCode = codeSchema.safeParse(formData.get("code"));
    if (!parsedCode.success) {
      return { step: "code", email, error: parsedCode.error.issues[0].message };
    }

    const { error } = await supabase.auth.verifyOtp({
      email,
      token: parsedCode.data,
      type: "email",
    });
    if (error) {
      return { step: "code", email, error: "That code didn't work or has expired. Try again or send a new one." };
    }
    redirect("/");
  }

  return { step: "email" };
}
