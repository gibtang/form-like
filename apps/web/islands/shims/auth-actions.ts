import { bridgeAction } from "../action-client";

export const loginAction = bridgeAction('app/(auth)/actions', 'loginAction');
export const googleSignInAction = bridgeAction('app/(auth)/actions', 'googleSignInAction');
export const signupAction = bridgeAction('app/(auth)/actions', 'signupAction');
export const resendVerificationAction = bridgeAction('app/(auth)/actions', 'resendVerificationAction');
export const forgotPasswordAction = bridgeAction('app/(auth)/actions', 'forgotPasswordAction');
export const resetPasswordAction = bridgeAction('app/(auth)/actions', 'resetPasswordAction');

// Type-only re-export; erased at build time (never bundled server-side).
export type { FormState } from "../../app/(auth)/actions";
