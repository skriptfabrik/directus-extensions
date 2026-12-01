import type { EmailPayload, EmailSendFilterContext } from './email-send-filter';
import { describe, expect, it, vi } from 'vitest';
import {
  createEmailSendFilter,
  getSubjectKeyEnvName,
  renderPlaceholders,
} from './email-send-filter';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;

/**
 * Minimal in-memory replacement for the Knex query builder methods used by the filter.
 */
const createDatabase = (tables: Tables) =>
  vi.fn((table: string) => {
    let rows = [...(tables[table] ?? [])];
    let columns: string[] = [];

    const project = (row: Row) =>
      columns.length === 0
        ? row
        : Object.fromEntries(columns.map((column) => [column, row[column]]));

    const builder = {
      select: (...selected: string[]) => {
        columns = selected;
        return builder;
      },
      where: (conditions: Row) => {
        rows = rows.filter((row) =>
          Object.entries(conditions).every(
            ([key, value]) => row[key] === value,
          ),
        );

        return builder;
      },
      whereIn: (column: string, values: unknown[]) => {
        rows = rows.filter((row) => values.includes(row[column]));
        return builder;
      },
      whereRaw: (_sql: string, [column, value]: [string, string]) => {
        rows = rows.filter(
          (row) => String(row[column]).toLowerCase() === value,
        );

        return builder;
      },
      first: async () => rows.map((row) => project(row))[0],
      // eslint-disable-next-line unicorn/no-thenable
      then: (
        resolve: (rows: Row[]) => unknown,
        reject: (error: unknown) => unknown,
      ) =>
        Promise.resolve(rows.map((row) => project(row))).then(resolve, reject),
    };

    return builder;
  });

const defaultTables = (): Tables => ({
  directus_settings: [{ project_name: 'Luna', default_language: 'de-DE' }],
  directus_users: [
    {
      email: 'jane@example.com',
      first_name: 'Jane',
      last_name: 'Doe',
      language: null,
    },
  ],
  directus_translations: [
    {
      key: 'email_subject.password_reset',
      language: 'de-DE',
      value: 'Passwort zurücksetzen',
    },
    {
      key: 'email_subject.password_reset',
      language: 'en-US',
      value: 'Reset your password',
    },
    {
      key: 'email_subject.password_reset',
      language: 'fr-FR',
      value: 'Réinitialisez votre mot de passe',
    },
  ],
});

const setup = ({
  tables = defaultTables(),
  env = {},
}: { tables?: Tables; env?: Record<string, unknown> } = {}) => {
  const database = createDatabase(tables);
  const logger = { warn: vi.fn(), error: vi.fn() };

  const filter = createEmailSendFilter({
    database,
    env,
    logger,
  } as unknown as EmailSendFilterContext);

  return { database, logger, filter };
};

const payload = (
  name: string,
  data?: Record<string, unknown>,
): EmailPayload => ({
  to: 'jane@example.com',
  subject: 'Original subject',
  template: { name, data: data ?? { email: 'jane@example.com' } },
});

describe('getSubjectKeyEnvName', () => {
  it('derives the environment variable name from the template name', () => {
    expect(getSubjectKeyEnvName('password-reset')).toBe(
      'EMAIL_SUBJECT_KEY_PASSWORD_RESET',
    );

    expect(getSubjectKeyEnvName('order.confirmation-v2')).toBe(
      'EMAIL_SUBJECT_KEY_ORDER_CONFIRMATION_V2',
    );
  });
});

describe('renderPlaceholders', () => {
  it('replaces known variables and removes unknown ones', () => {
    expect(
      renderPlaceholders('Hi {{ first_name }}{{missing}}, {{ count }}', {
        first_name: 'Jane',
        count: 3,
      }),
    ).toBe('Hi Jane, 3');
  });

  it('does not render non-primitive values', () => {
    expect(renderPlaceholders('{{ user }}', { user: { name: 'Jane' } })).toBe(
      '',
    );
  });
});

describe('createEmailSendFilter', () => {
  it('translates the subject into the project default language and adds the user name', async () => {
    const { filter } = setup();

    await expect(filter(payload('password-reset'))).resolves.toEqual({
      to: 'jane@example.com',
      subject: 'Passwort zurücksetzen',
      template: {
        name: 'password-reset',
        data: {
          email: 'jane@example.com',
          first_name: 'Jane',
          last_name: 'Doe',
        },
      },
    });
  });

  it('finds the user case-insensitively', async () => {
    const { filter } = setup();

    const result = await filter(
      payload('password-reset', { email: 'Jane@Example.com' }),
    );

    expect(result.template?.data).toMatchObject({ first_name: 'Jane' });
  });

  it("prefers the user's language", async () => {
    const tables = defaultTables();
    tables['directus_users']![0]!['language'] = 'fr-FR';
    const { filter } = setup({ tables });

    const result = await filter(payload('password-reset'));

    expect(result.subject).toBe('Réinitialisez votre mot de passe');
  });

  it("falls back to the project default language if the user's language is not translated", async () => {
    const tables = defaultTables();
    tables['directus_users']![0]!['language'] = 'es-ES';
    const { filter } = setup({ tables });

    const result = await filter(payload('password-reset'));

    expect(result.subject).toBe('Passwort zurücksetzen');
  });

  it('falls back to en-US if the project default language is not translated', async () => {
    const tables = defaultTables();
    tables['directus_settings']![0]!['default_language'] = 'es-ES';
    const { filter } = setup({ tables });

    const result = await filter(payload('password-reset'));

    expect(result.subject).toBe('Reset your password');
  });

  it('uses the configured fallback language', async () => {
    const tables = defaultTables();
    tables['directus_settings']![0]!['default_language'] = 'es-ES';
    const { filter } = setup({
      tables,
      env: { EMAIL_SUBJECT_FALLBACK_LANGUAGE: 'fr-FR' },
    });

    const result = await filter(payload('password-reset'));

    expect(result.subject).toBe('Réinitialisez votre mot de passe');
  });

  it('uses the subject key configured via environment variable', async () => {
    const tables = defaultTables();

    tables['directus_translations']!.push({
      key: 'custom.reset',
      language: 'de-DE',
      value: 'Neues Passwort',
    });

    const { filter } = setup({
      tables,
      env: { EMAIL_SUBJECT_KEY_PASSWORD_RESET: 'custom.reset' },
    });

    const result = await filter(payload('password-reset'));

    expect(result.subject).toBe('Neues Passwort');
  });

  it('translates any template with a subject key configured via environment variable', async () => {
    const tables = defaultTables();

    tables['directus_translations']!.push({
      key: 'email_subject.order_confirmation',
      language: 'de-DE',
      value: 'Deine Bestellung bei {{ projectName }}',
    });

    const { filter } = setup({
      tables,
      env: {
        EMAIL_SUBJECT_KEY_ORDER_CONFIRMATION:
          'email_subject.order_confirmation',
      },
    });

    const result = await filter(payload('order-confirmation'));

    expect(result.subject).toBe('Deine Bestellung bei Luna');
  });

  it('does not translate templates without a subject key', async () => {
    const { filter, logger } = setup();

    const result = await filter(payload('custom-template'));

    expect(result.subject).toBe('Original subject');
    expect(result.template?.data).toMatchObject({ first_name: 'Jane' });
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('disables the translation if the subject key is set to false', async () => {
    const { filter } = setup({
      env: { EMAIL_SUBJECT_KEY_PASSWORD_RESET: false },
    });

    const result = await filter(payload('password-reset'));

    expect(result.subject).toBe('Original subject');
  });

  it('renders placeholders with the template data and project name', async () => {
    const tables = defaultTables();

    tables['directus_translations']![0]!['value'] =
      'Hallo {{ first_name }}, dein Passwort für {{ projectName }}';

    const { filter } = setup({ tables });

    const result = await filter(payload('password-reset'));

    expect(result.subject).toBe('Hallo Jane, dein Passwort für Luna');
  });

  it('keeps names provided by the template data', async () => {
    const tables = defaultTables();

    tables['directus_translations']!.push({
      key: 'email_subject.user_registration',
      language: 'de-DE',
      value: 'Willkommen {{ first_name }}',
    });

    const { filter } = setup({ tables });

    const result = await filter(
      payload('user-registration', {
        email: 'jane@example.com',
        first_name: 'Janet',
        last_name: null,
      }),
    );

    expect(result.subject).toBe('Willkommen Janet');

    expect(result.template?.data).toMatchObject({
      first_name: 'Janet',
      last_name: 'Doe',
    });
  });

  it('keeps the original subject and logs a warning if no translation exists', async () => {
    const tables = defaultTables();
    tables['directus_translations'] = [];
    const { filter, logger } = setup({ tables });

    const result = await filter(payload('password-reset'));

    expect(result.subject).toBe('Original subject');

    expect(logger.warn).toHaveBeenCalledWith(
      'No translation found for email subject key "email_subject.password_reset" in languages "de-DE", "en-US"',
    );
  });

  it('translates the subject without user if no email is given', async () => {
    const { filter, database } = setup();

    const result = await filter(payload('password-reset', {}));

    expect(result.subject).toBe('Passwort zurücksetzen');
    expect(database).not.toHaveBeenCalledWith('directus_users');
  });

  it('returns payloads without template unchanged', async () => {
    const { filter, database } = setup();
    const original = { to: 'jane@example.com', subject: 'Hello' };

    await expect(filter(original)).resolves.toBe(original);
    expect(database).not.toHaveBeenCalled();
  });

  it('returns the original payload and logs an error if the database fails', async () => {
    const { filter, database, logger } = setup();
    const error = new Error('Database unavailable');

    database.mockImplementation(() => {
      throw error;
    });

    const original = payload('password-reset');

    await expect(filter(original)).resolves.toBe(original);

    expect(logger.error).toHaveBeenCalledWith(
      error,
      'Could not translate email subject, sending email unchanged',
    );
  });
});
