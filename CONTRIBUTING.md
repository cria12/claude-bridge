# Contributing

Bug reports, fixes and better translations are welcome.

1. Fork the repository and create a branch.
2. Make one focused change. The project has no npm dependencies; please keep it that way.
3. Run the tests:

   ```bash
   npm test
   claude plugin test widget/bridge-projects
   ```

4. Open a pull request that says what changes for the person using it.

**Translations** of the README are in `docs/i18n`. The widgets' text is in `widget/chat/index.html` and `widget/bridge-projects/hooks/strings.ts`, in the `STRINGS` table of each file. They were drafted with AI, so corrections from native speakers help a lot. When you change `README.md`, update the translations you can and mention the others in the pull request.

**Never include real chats** in issues, tests or screenshots. Use invented examples.
