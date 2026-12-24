# DraftCrew

You give DraftCrew a folder of files and say what you want. A small AI crew plans it, reads your files, works out the numbers, and builds a real PowerPoint, Word or Excel file.

![DraftCrew building a pitch deck](docs/making-a-deck.jpg)

## Try these

- "Make a report from all of these files. Cover sales, what customers think, our plans and the risks."
- "Use these files to make a pitch deck. It needs the problem, a growth chart, the money we want to raise and the team."
- "Take the data from this Excel sheet and make an annual report for 2026."

It reads Word, Excel, PowerPoint, PDF, CSV and text files. It can't read scanned pages.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm start
```

Press **Practice run, no AI** first. It uses made-up sample files and prepared answers, so you can see how everything works without a key.

For real jobs, open **Settings** and add your own AI key:

| Service | Get a key | Good to know |
|---|---|---|
| Groq | [console.groq.com/keys](https://console.groq.com/keys) | Has a free plan. Its [limits](https://console.groq.com/docs/rate-limits) mean a few jobs a day, with short waits. |
| Claude | [platform.claude.com](https://platform.claude.com/settings/keys) | Paid. |
| Grok (xAI) | [console.x.ai](https://console.x.ai) | Paid. |
| Other | | Any service that speaks the OpenAI chat format and supports tools. |

We test with stand-ins for these services. If one of them acts up, please open an issue.

### Make a Windows app

```
npm run package
```

You'll find `DraftCrew.exe` in `dist/DraftCrew-win32-x64`. The app isn't signed, so Windows warns you the first time you open it.

## Watch it work in Office

Have desktop Office on Windows? DraftCrew opens Excel, Word or PowerPoint and fills the file in while you watch. It opens your spreadsheet read-only and selects the columns it's adding up. No Office? You watch the same thing inside the app, and you still get the file.

## Meet the crew

1. **Planner** lists what your file must have. You approve the plan before any work starts.
2. **Readers** take notes from your documents.
3. **Number cruncher** picks which sums to do. Plain code does the arithmetic, not the AI.
4. **Builder** writes the slides, sections or sheets.
5. **Checker** compares the result with what you asked for, and traces every number back to your files. If it can't find one, it tells you.

AI still makes mistakes. Read the file before you send it to anyone.

## Your files and your key

- DraftCrew reads the folder you pick, and one level of folders inside it. Nothing else.
- It never changes or deletes your files. Every result is a new file in a folder called `Made by DraftCrew`.
- It can't run commands on your computer.
- It sends the text of the files you tick to the AI service you chose. Don't tick anything you wouldn't share with them.
- Your key stays on your computer, locked with your system's own encryption.

## Look inside

| Where | What |
|---|---|
| `src/engine/crew.js` | The crew, step by step |
| `src/engine/providers.js` | Talks to the AI services |
| `src/engine/tables.js`, `calc.js` | Does the sums |
| `src/engine/numbers.js` | Traces numbers back to your files |
| `src/engine/deck.js`, `report.js`, `sheet.js` | Make the files |
| `src/office/live.ps1` | Works Excel, Word and PowerPoint |
| `src/ui` | The window |

Run the tests with `npm test`.

The code is under the [MIT licence](LICENSE). The fonts, Lalezar and Hanken Grotesk, use the SIL Open Font License. Corner Cup, the business in the sample files, isn't real.
