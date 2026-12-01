# Directus Email Subjects Hook

Translates the subjects of Directus emails using translation keys that can be configured via environment variables.

## Features

- Replaces the subject of the system emails for **password reset**, **user invitation** and **user registration** with a
  translation from the Directus translation strings (`directus_translations`).
- Translates the subject of any other email template, e.g. custom templates sent by flows, once a translation key is
  configured for it.
- Uses the recipient's language, falling back to the project's default language and finally to a configurable fallback
  language (`en-US` by default).
- Supports placeholders like `{{ first_name }}` or `{{ projectName }}` in the translated subjects.
- Adds the recipient's `first_name` and `last_name` to the template data, so they can be used in custom email templates
  (e.g. `Hello {{ first_name }}`).
- Never prevents an email from being sent: if no translation exists or an error occurs, the email is sent with its
  original subject and a warning or error is logged.

## Requirements

- Directus 11.0.0+

## Installation

Refer to the [Official Guide](https://directus.io/docs/self-hosting/including-extensions) for details on installing the
extension from the Marketplace or manually.

## Configuration

### Subject Keys

The translation key of an email template is read from the environment variable `EMAIL_SUBJECT_KEY_<TEMPLATE>`, where
`<TEMPLATE>` is the template name in upper case with all non-alphanumeric characters replaced by `_`. The Directus
system email templates have default keys:

| Variable                              | Email template      | Default key                       |
| ------------------------------------- | ------------------- | --------------------------------- |
| `EMAIL_SUBJECT_KEY_PASSWORD_RESET`    | `password-reset`    | `email_subject.password_reset`    |
| `EMAIL_SUBJECT_KEY_USER_INVITATION`   | `user-invitation`   | `email_subject.user_invitation`   |
| `EMAIL_SUBJECT_KEY_USER_REGISTRATION` | `user-registration` | `email_subject.user_registration` |

Other templates are only translated if a key is configured, e.g. `EMAIL_SUBJECT_KEY_ORDER_CONFIRMATION` for the template
`order-confirmation`. Set a variable to `false` to disable the translation of a template.

### Languages

The subject is translated into the first language with an existing translation, in this order:

1. The language of the user with the recipient's email address (`directus_users.language`), if the template data
   contains an `email`
2. The project's default language (**Settings → Project Settings → Default Language**)
3. The fallback language configured with `EMAIL_SUBJECT_FALLBACK_LANGUAGE` (default: `en-US`)

Directus reads the environment variables on startup, so it has to be restarted after changing them.

## Usage

1. Open **Settings → Translations** in the Directus Data Studio.
2. Create a translation string for each subject key you want to translate, e.g. `email_subject.password_reset`.
3. Add translations for the languages of your users, e.g. `Reset your password` for `en-US` and `Passwort zurücksetzen`
   for `de-DE`.

From now on, the corresponding emails are sent with the translated subject. Emails without a configured key or without a
matching translation keep their original subject.

### Placeholders

Translated subjects can contain placeholders in the form of `{{ variable }}`. Available variables are all values of the
template data and `projectName`. For the Directus system emails these are:

| Variable      | Description                                                                   |
| ------------- | ----------------------------------------------------------------------------- |
| `email`       | Email address of the recipient                                                |
| `first_name`  | First name of the recipient (if available)                                    |
| `last_name`   | Last name of the recipient (if available)                                     |
| `url`         | Link to reset the password, accept the invitation or verify the email address |
| `projectName` | Name of the project                                                           |

Example: `Hello {{ first_name }}, reset your password for {{ projectName }}`

Unknown variables and variables without a value are replaced with an empty string. Only simple variables are supported,
Liquid tags and filters are not.
