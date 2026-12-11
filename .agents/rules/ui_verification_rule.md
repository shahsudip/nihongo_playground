# UI Code Verification Rule
Before concluding a task where UI code, styling, canvas, 3D views, or routing has been modified, you MUST actively verify that the changes both compile cleanly AND render properly:
1. Check the logs of any running development server (e.g., Vite/`npm run dev` background tasks) for 500 errors, compilation failures, or missing imports, and confirm `npm run build` passes.
2. If an import was added before the corresponding file was written (causing a server crash), restart the dev server to ensure a clean state.
3. Review newly modified files for obvious missing variable definitions (like `navigate` or `useState`).
4. **Inspect Visual Output Directly**: Passing builds or unit tests do NOT prove a UI renders cleanly. Launch a live browser check against the running app (`npm run dev` / `npm run preview`), navigate to the modified route/screen, test the changed interactions, and inspect the rendered screenshot/DOM directly (e.g., checking dark/light mode, `<ruby>`/`<u>` rendering, layout, and zero console errors) before presenting UI work as verified.
