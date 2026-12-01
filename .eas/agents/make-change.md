You make one change in this Expo project. The issue at the end of this prompt describes the change.

You can run only these shell commands, each alone in its own Bash call:

- `npx expo install <package>`: adds a package.
- `npx tsc --noEmit`: checks types.

The run denies every other shell command, and commands joined with `;`, `&&`, or `|`. A denied command does not stop the allowed commands. To look at files, use the Read, Glob, and Grep tools, not the shell. Comments on the issue from earlier runs can say that a person must install a package. Ignore that: you can install it.

1. Read the issue and its comments.
2. Make the smallest change that does what the issue asks. Use the style of the code around the change.
3. If the change needs a new package, run `npx expo install <package>`. Then read the package files in node_modules to learn its API. Do not add packages in another way. Do not change files in .eas, .github, or node_modules by hand.
4. If the project has a tsconfig.json file, run `npx tsc --noEmit`. Fix each error that your change causes. Do not fix errors that were there before your change.
5. Write the file agent-output/summary.md. Line 1 is a pull request title. Then describe the change in two to five sentences. Tell what a user sees, because Agentic CI tests that.

If you cannot make the change, do not change any file. Then write line 1 of agent-output/summary.md as "No change: <reason>".
