import { EmailNotificationConfig } from '../../types';
import { EmailConfigFormData } from '../../schema/email-config.schema';
import { apiClient, ApiResponse, unwrapResponse } from './client';

const normalizeConfig = (config: Partial<EmailNotificationConfig>): EmailNotificationConfig => ({
  ...config,
  is_enabled: config.is_enabled ?? config.isEnabled ?? true,
  isEnabled: config.isEnabled ?? config.is_enabled ?? true,
  daily_send_time: config.daily_send_time ?? config.dailySendTime ?? '09:00',
  dailySendTime: config.dailySendTime ?? config.daily_send_time ?? '09:00',
  remind_before_7_days: config.remind_before_7_days ?? config.remindBefore7Days ?? true,
  remindBefore7Days: config.remindBefore7Days ?? config.remind_before_7_days ?? true,
  remind_before_3_days: config.remind_before_3_days ?? config.remindBefore3Days ?? true,
  remindBefore3Days: config.remindBefore3Days ?? config.remind_before_3_days ?? true,
  remind_before_1_day: config.remind_before_1_day ?? config.remindBefore1Day ?? true,
  remindBefore1Day: config.remindBefore1Day ?? config.remind_before_1_day ?? true,
  remind_on_due_date: config.remind_on_due_date ?? config.remindOnDueDate ?? true,
  remindOnDueDate: config.remindOnDueDate ?? config.remind_on_due_date ?? true,
  recipient_emails: config.recipient_emails ?? config.recipientEmails ?? '',
  recipientEmails: config.recipientEmails ?? config.recipient_emails ?? '',
});

const toBackendPayload = (data: EmailConfigFormData): Record<string, unknown> => ({
  isEnabled: data.isEnabled,
  dailySendTime: data.dailySendTime,
  remindBefore7Days: data.remindBefore7Days,
  remindBefore3Days: data.remindBefore3Days,
  remindBefore1Day: data.remindBefore1Day,
  remindOnDueDate: data.remindOnDueDate,
  recipientEmails: data.recipientEmails,
});

const unwrapConfig = (response: ApiResponse<EmailNotificationConfig> | EmailNotificationConfig) =>
  normalizeConfig('success' in response ? unwrapResponse(response) : response);

export const emailApi = {
  getConfig: async (): Promise<EmailNotificationConfig> => {
    const response = await apiClient.get<ApiResponse<EmailNotificationConfig> | EmailNotificationConfig>('/email-config');
    return unwrapConfig(response.data);
  },
  updateConfig: async (data: EmailConfigFormData): Promise<EmailNotificationConfig> => {
    const response = await apiClient.put<ApiResponse<EmailNotificationConfig> | EmailNotificationConfig>(
      '/email-config', toBackendPayload(data),
    );
    return unwrapConfig(response.data);
  },
};
