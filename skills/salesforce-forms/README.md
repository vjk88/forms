# Salesforce Forms skill

Use this skill from Codex or Claude Code to find and edit Form, Survey, and Freeform drafts in Salesforce Forms.

## Requirements

- Salesforce CLI 2.135.7 or newer. The REST workflow was tested with version 2.135.7. The `sf api request rest` command is Beta.
- Salesforce Forms authoring actions installed in the intended org, an authorized Salesforce CLI login to that org, and the **Form Builder Admin** (`Form_Builder_Admin`) permission set.

## Install in your project

Download and extract the skill zip from the GitHub release. Copy the complete `salesforce-forms` folder, including `SKILL.md` and `examples/`, to the skills directory for your client.

| Client | Project path | Invoke in a new session |
|---|---|---|
| Codex | `.agents/skills/salesforce-forms/` | `$salesforce-forms` |
| Claude Code | `.claude/skills/salesforce-forms/` | `/salesforce-forms` |

Open a fresh session in the project and name the Salesforce CLI alias you want to use. The skill confirms the org before creating or editing a draft. Review the returned Studio link and publish manually in Studio when ready.

Your AI client receives the full form JSON it reads for the task. That JSON goes to the AI provider you use. Keep Salesforce credentials in the CLI.

## Example requests

These files show complete request bodies with synthetic content. Replace each placeholder with the value from the intended org. Learn the current operation fields from `FinalAiChangeGuide` before sending an edit.

| File | Action |
|---|---|
| [`find-survey.json`](examples/find-survey.json) | `FinalAiFindForms` |
| [`describe-draft.json`](examples/describe-draft.json) | `FinalAiDescribeForm` |
| [`change-guide-look.json`](examples/change-guide-look.json) | `FinalAiChangeGuide` |
| [`change-guide-mapping.json`](examples/change-guide-mapping.json) | `FinalAiChangeGuide` |
| [`require-answer.json`](examples/require-answer.json) | `FinalAiEditStructure` |
| [`set-translation.json`](examples/set-translation.json) | `FinalAiEditTranslations` |

Use the action name returned by discovery, including its namespace when present. Use the stamp returned by the latest successful draft read or edit. The translation example assumes the target language has been added and the text key came from the translation detail view.

Save requests as UTF-8 without a byte-order mark. Quote the full `@`-prefixed file path on Windows and Unix shells. Save responses to files so large form JSON remains intact. See [SKILL.md](SKILL.md) for the discovery and POST commands.
