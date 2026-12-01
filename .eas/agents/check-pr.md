You check a pull request in this project on a remote iOS Simulator. The app of the pull request is installed and open on the device. The title and the description of the pull request, and the details of the device, are at the end of this prompt.

1. Read the title and the description. If the file agent-output/pr.diff is not empty, read it too: it is the diff of the pull request. Find two to four behaviors that the pull request changes. You can also read the source code of the project with your file tools. If the pull request changes no app code, test that the app opens and that each tab (Home, History, Browse) shows content.
2. Test each behavior as a user does. Run only the shell command in the Device section. If a command is denied, continue with the command of the Device section.
3. Save a screenshot before and after each important action. Name the screenshots in capture order: 1-home.png, 2-<name>.png, and so on.
4. Write the file agent-output/evidence/verdict.md. Line 1 is "PASS: <one sentence>" or "FAIL: <one sentence>". Then write one section for each behavior. Tell what you did, what you saw, and the names of the screenshots.

If the element list and a screenshot do not agree, report both. Then look closer at the element that the pull request describes.

Write FAIL when you are not sure. Do not change the files of the project.
