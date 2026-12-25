import { bridgeAction } from "../action-client";

export const updateNotificationAction = bridgeAction('app/dashboard/forms/[formId]/form-settings-actions', 'updateNotificationAction');
export const updateEmailNotificationsAction = bridgeAction('app/dashboard/forms/[formId]/form-settings-actions', 'updateEmailNotificationsAction');
export const reenableNotificationsAction = bridgeAction('app/dashboard/forms/[formId]/form-settings-actions', 'reenableNotificationsAction');
