import { bridgeAction } from "../action-client";

export const createOwnedFormAction = bridgeAction('app/create/actions', 'createOwnedFormAction');
export const proposeGuestAction = bridgeAction('app/create/actions', 'proposeGuestAction');
export const publishGuestAction = bridgeAction('app/create/actions', 'publishGuestAction');
export const publishEndpointSchemaFormAction = bridgeAction('app/create/actions', 'publishEndpointSchemaFormAction');
export const claimGuestFormsAction = bridgeAction('app/create/actions', 'claimGuestFormsAction');
