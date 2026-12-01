# Directus Email Subjects

Translates the subjects of Directus system emails using translation keys that can be configured via environment
variables.

## Features

- Replaces the subject of the system emails for **password reset**, **user invitation** and **user registration** with a
  translation from the Directus translation strings (`directus_translations`).
- Uses the project's default language (`directus_settings.default_language`), falling back to `en-US`.
- Adds the recipient's `first_name` and `last_name` to the template data of the **password reset** and **user
  invitation** emails, so they can be used in custom email templates (e.g. `Hello {{ first_name }}`).
- Keeps the original subject and logs a warning if no translation exists for the configured key.

## Requirements

- Directus 11.0.0+

## Installation

Refer to the [Official Guide](https://directus.io/docs/self-hosting/including-extensions) for details on installing the
extension from the Marketplace or manually.

## Configuration

The translation keys used for the email subjects can be customized with the following environment variables:

| Variable                              | Email template      | Default key                       |
| ------------------------------------- | ------------------- | --------------------------------- |
| `EMAIL_SUBJECT_KEY_PASSWORD_RESET`    | `password-reset`    | `email_subject.password_reset`    |
| `EMAIL_SUBJECT_KEY_USER_INVITATION`   | `user-invitation`   | `email_subject.user_invitation`   |
| `EMAIL_SUBJECT_KEY_USER_REGISTRATION` | `user-registration` | `email_subject.user_registration` |

The environment variables are read once when the extension is loaded, so Directus has to be restarted after changing
them.

## Usage

1. Open **Settings → Translations** in the Directus Data Studio.
2. Create a translation string for each subject key you want to translate, e.g. `email_subject.password_reset`.
3. Add a translation for the project's default language (see **Settings → Project Settings → Default Language**), e.g.
   `Reset your password`.

From now on, the corresponding system emails are sent with the translated subject. Emails without a configured key or
without a matching translation keep their original subject.
