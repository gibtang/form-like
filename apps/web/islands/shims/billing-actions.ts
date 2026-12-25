import { bridgeAction } from "../action-client";

export const startCheckoutAction = bridgeAction('app/dashboard/settings/billing-actions', 'startCheckoutAction');
export const completeCheckoutAction = bridgeAction('app/dashboard/settings/billing-actions', 'completeCheckoutAction');
export const cancelProAction = bridgeAction('app/dashboard/settings/billing-actions', 'cancelProAction');
export const resumeProAction = bridgeAction('app/dashboard/settings/billing-actions', 'resumeProAction');
