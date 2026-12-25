import { bridgeAction } from "../action-client";

export const createFormAction = bridgeAction('app/dashboard/actions', 'createFormAction');
export const updateDraftAction = bridgeAction('app/dashboard/actions', 'updateDraftAction');
export const proposeAction = bridgeAction('app/dashboard/actions', 'proposeAction');
