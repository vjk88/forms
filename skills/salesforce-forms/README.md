# Salesforce Forms skill

The same skill folder works in Claude Code and Codex. Install Salesforce CLI and sign in to the intended Salesforce org with an existing CLI login. Authoring actions are granted through the Form_Builder_Admin permission set when they ship. The skill uses the beta sf api request rest command. The REST proof tested Salesforce CLI 2.135.7.

## Install for the current project

- Claude Code copies the complete salesforce-forms folder to .claude/skills/salesforce-forms.
- Codex copies the complete salesforce-forms folder to .agents/skills/salesforce-forms.

Start a new session in that project and invoke the Salesforce Forms skill. During the proof you can ask it to run the Salesforce Forms REST probe on revclouddev. The probe exercises request and response handling with synthetic text.

For authoring, review the returned draft link in Studio and publish manually when ready. The form JSON read by the skill goes to the AI provider you are using.
