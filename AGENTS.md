# Project instructions

1. Use plain, simple language in every language. Prefer short sentences and common words. Explain technical terms the first time you use them. Put the main answer first. Avoid unnecessary detail and jargon unless I ask for more detail.
2. Evaluate whether proposed plans follow common practices, clean-code principles, simplicity, and the existing codebase’s conventions. If not, explain the concern and offer suitable alternatives.
3. Clearly distinquish between user's questions and orders. Dont start coding when only asked questions. Wait for explicit order.

## Clean Code Principles

1. Don't nest ternary or other logical operations. Extract into independent statements.
2. Prefer using an optional chain expression, as it's more concise and easier to read.
3. Maximal allowed Cognitive Complexity is 15
4. Use <progress> instead of the \"progressbar\" role to ensure accessibility across all devices.
5. Utilize Javascript's more advanced options for ex. nullish operator, optional chaining etc.
6. Promises must be awaited, end with a call to .catch, end with a call to .then with a rejection handler or be explicitly marked as ignored with the `void` operator.
7. Place file-local helper function declarations after the primary exported component, class, or function in the file.

