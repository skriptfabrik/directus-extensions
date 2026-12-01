import type { defineHook } from '@directus/extensions-sdk';

type HookContext = Parameters<Parameters<typeof defineHook>[0]>[1];

export type EmailSendFilterContext = Pick<
  HookContext,
  'database' | 'env' | 'logger'
>;

interface EmailTemplate {
  name: string;
  data?: Record<string, unknown>;
}

export interface EmailPayload {
  subject?: string;
  template?: EmailTemplate;
  [key: string]: unknown;
}

interface UserRow {
  first_name: string | null;
  last_name: string | null;
  language: string | null;
}

interface SettingsRow {
  project_name: string | null;
  default_language: string | null;
}

interface TranslationRow {
  language: string;
  value: string;
}

const SUBJECT_KEY_ENV_PREFIX = 'EMAIL_SUBJECT_KEY_';
const FALLBACK_LANGUAGE_ENV_NAME = 'EMAIL_SUBJECT_FALLBACK_LANGUAGE';
const DEFAULT_FALLBACK_LANGUAGE = 'en-US';
const DEFAULT_PROJECT_NAME = 'Directus';

// Default translation keys for the Directus system email templates
const DEFAULT_SUBJECT_KEYS: Record<string, string> = {
  'password-reset': 'email_subject.password_reset',
  'user-invitation': 'email_subject.user_invitation',
  'user-registration': 'email_subject.user_registration',
};

/**
 * Get the name of the environment variable holding the subject key of an email template,
 * e.g. `password-reset` → `EMAIL_SUBJECT_KEY_PASSWORD_RESET`.
 */
export const getSubjectKeyEnvName = (templateName: string) =>
  SUBJECT_KEY_ENV_PREFIX +
  templateName.toUpperCase().replaceAll(/[^A-Z0-9]+/g, '_');

/**
 * Replace `{{ variable }}` placeholders with the given variables. Unknown variables and
 * variables without a primitive value are replaced with an empty string.
 */
export const renderPlaceholders = (
  text: string,
  variables: Record<string, unknown>,
) =>
  text.replaceAll(/\{\{\s*(\w+)\s*\}\}/g, (_match, name: string) => {
    const value = variables[name];

    return ['string', 'number', 'boolean'].includes(typeof value)
      ? String(value)
      : '';
  });

export const createEmailSendFilter = ({
  database,
  env,
  logger,
}: EmailSendFilterContext) => {
  const fallbackLanguage = String(
    env[FALLBACK_LANGUAGE_ENV_NAME] || DEFAULT_FALLBACK_LANGUAGE,
  );

  // Resolve the subject key from the environment; `false` disables the translation
  const getSubjectKey = (templateName: string) => {
    const value = env[getSubjectKeyEnvName(templateName)];

    if (value === false) {
      return;
    }

    return value ? String(value) : DEFAULT_SUBJECT_KEYS[templateName];
  };

  const findUser = async (email: string): Promise<UserRow | undefined> =>
    database('directus_users')
      .select('first_name', 'last_name', 'language')
      .whereRaw('LOWER(??) = ?', ['email', email.toLowerCase()])
      .first();

  const getSettings = async (): Promise<SettingsRow | undefined> =>
    database('directus_settings')
      .select('project_name', 'default_language')
      .first();

  // Find the translation of the first language in the given order of precedence
  const findTranslation = async (key: string, languages: string[]) => {
    const rows: TranslationRow[] = await database('directus_translations')
      .select('language', 'value')
      .where({ key })
      .whereIn('language', languages);

    return languages
      .map((language) => rows.find((row) => row.language === language))
      .find((row) => row !== undefined);
  };

  const translateSubject = async (
    payload: EmailPayload,
  ): Promise<EmailPayload> => {
    const { template } = payload;

    if (!template) {
      return payload;
    }

    const email = template.data?.['email'];
    const user =
      typeof email === 'string' && email ? await findUser(email) : undefined;

    // Add the user's first and last name to the template data unless already provided
    const data = {
      ...template.data,
      ...(user && {
        first_name: template.data?.['first_name'] ?? user.first_name,
        last_name: template.data?.['last_name'] ?? user.last_name,
      }),
    };

    const result = { ...payload, template: { ...template, data } };
    const subjectKey = getSubjectKey(template.name);

    if (!subjectKey) {
      return result;
    }

    // Prefer the user's language, then the project's default language and finally the fallback language
    const settings = await getSettings();
    const languages = [
      user?.language,
      settings?.default_language,
      fallbackLanguage,
    ].filter(
      (language, index, all): language is string =>
        !!language && all.indexOf(language) === index,
    );

    const translation = await findTranslation(subjectKey, languages);

    if (!translation) {
      logger.warn(
        `No translation found for email subject key "${subjectKey}" in languages "${languages.join('", "')}"`,
      );

      return result;
    }

    const subject = renderPlaceholders(translation.value, {
      projectName: settings?.project_name || DEFAULT_PROJECT_NAME,
      ...data,
    });

    return { ...result, subject };
  };

  // Never prevent an email from being sent, fall back to the original payload on errors
  return async (payload: EmailPayload): Promise<EmailPayload> => {
    try {
      return await translateSubject(payload);
    } catch (error) {
      logger.error(
        error,
        'Could not translate email subject, sending email unchanged',
      );

      return payload;
    }
  };
};
