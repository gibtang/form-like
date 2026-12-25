import { bridgeAction } from "../action-client";

export const generateEndpointKeyAction = bridgeAction('app/dashboard/forms/[formId]/endpoint-actions', 'generateEndpointKeyAction');
export const revokeEndpointAction = bridgeAction('app/dashboard/forms/[formId]/endpoint-actions', 'revokeEndpointAction');
export const saveEndpointWhitelistAction = bridgeAction('app/dashboard/forms/[formId]/endpoint-actions', 'saveEndpointWhitelistAction');
