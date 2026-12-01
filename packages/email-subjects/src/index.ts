import { defineHook } from '@directus/extensions-sdk';

interface EmailTemplate {
  name: string;
  data: Record<string, unknown>;
}

interface EmailPayload {
  subject?: string;
  template?: EmailTemplate;
  [key: string]: unknown;
}

// Environment variable and default translation key per email template
const SUBJECT_KEY_CONFIG: Record<string, [envName: string, key: string]> = {
  'password-reset': [
    'EMAIL_SUBJECT_KEY_PASSWORD_RESET',
    'email_subject.password_reset',
  ],
  'user-invitation': [
    'EMAIL_SUBJECT_KEY_USER_INVITATION',
    'email_subject.user_invitation',
  ],
  'user-registration': [
    'EMAIL_SUBJECT_KEY_USER_REGISTRATION',
    'email_subject.user_registration',
  ],
};

const USER_NAME_TEMPLATES = new Set(['password-reset', 'user-invitation']);

export default defineHook(({ filter }, { database, env, logger }) => {
  // Resolve the subject keys from the environment, falling back to the defaults
  const subjectKeys = new Map(
    Object.entries(SUBJECT_KEY_CONFIG).map(
      ([template, [envName, defaultKey]]) => [
        template,
        String(env[envName] ?? defaultKey),
      ],
    ),
  );

  // Read the subject from the Directus translations in the project's default language
  const translateSubject = async (key: string) => {
    const settings = await database('directus_settings')
      .select('default_language')
      .first();

    const language: string = settings?.default_language ?? 'en-US';

    const translation = await database('directus_translations')
      .select('value')
      .where({ key, language })
      .first();

    if (!translation) {
      logger.warn(
        `No translation found for email subject key "${key}" in language "${language}"`,
      );
    }

    return translation?.value as string | undefined;
  };

  filter<EmailPayload>('email.send', async (payload) => {
    let { template } = payload;

    // Add the user's first and last name to the template data if available
    const email = template?.data?.['email'];

    if (
      template &&
      USER_NAME_TEMPLATES.has(template.name) &&
      typeof email === 'string' &&
      email
    ) {
      const user = await database('directus_users')
        .select('first_name', 'last_name')
        .whereRaw('LOWER(??) = ?', ['email', email.toLowerCase()])
        .first();

      if (user) {
        template = { ...template, data: { ...template.data, ...user } };
      }
    }

    const subjectKey = template && subjectKeys.get(template.name);
    const subject = subjectKey && (await translateSubject(subjectKey));

    return { ...payload, template, ...(subject && { subject }) };
  });
});
