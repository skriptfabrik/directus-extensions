import type { EmailPayload } from './email-send-filter';
import { defineHook } from '@directus/extensions-sdk';
import { createEmailSendFilter } from './email-send-filter';

export default defineHook(({ filter }, context) => {
  filter<EmailPayload>('email.send', createEmailSendFilter(context));
});
