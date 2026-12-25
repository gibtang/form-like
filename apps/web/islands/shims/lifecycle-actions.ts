import { bridgeAction } from "../action-client";

export const publishFormAction = bridgeAction('app/dashboard/forms/[formId]/lifecycle-actions', 'publishFormAction');
export const closeFormAction = bridgeAction('app/dashboard/forms/[formId]/lifecycle-actions', 'closeFormAction');
export const reopenFormAction = bridgeAction('app/dashboard/forms/[formId]/lifecycle-actions', 'reopenFormAction');
export const archiveFormAction = bridgeAction('app/dashboard/forms/[formId]/lifecycle-actions', 'archiveFormAction');
export const unarchiveFormAction = bridgeAction('app/dashboard/forms/[formId]/lifecycle-actions', 'unarchiveFormAction');
export const deleteFormAction = bridgeAction('app/dashboard/forms/[formId]/lifecycle-actions', 'deleteFormAction');
