# Still Hiding

Two people proofread the same page without seeing each other's marks. How much they overlap tells you how many mistakes **neither** of them found.

It is for whoever signs off a flyer, menu, program or form before paying to print it. "Two of us have read it" sounds safe. This puts a number on what is left.

## Try it

**[still-hiding.amplify.app](https://still-hiding.amplify.app)** · [demo video, 2 minutes](https://youtu.be/yQOj2Yf0xAs)

Open the app and check the sample flyer. An AI has already proofread it. Tap every word that looks wrong, hand in your marks, and you see:

1. what you found, what the AI found, and what you both found
2. an estimate of how many mistakes you both missed
3. the mistakes themselves, because on the sample we planted them and know the answer

Then paste a page of your own and send the link to one other person. There are no accounts.

## How the estimate works

If two people work separately and keep finding the same mistakes, there are probably not many others. If they keep finding different ones, there must be more. George Pólya worked out the sum for proofreaders in 1976 ("Probabilities in Proofreading", *American Mathematical Monthly* 83). Biologists use the same idea to count fish.

The usual sum assumes every mistake is equally easy to see, and people do not work that way. We tested it on material with a fixed list of known mistakes, where many people had each checked the same thing on their own. On average it guessed too low in every test. This app allows for some mistakes being harder to see than others, and for one reader being sharper than the other. It still guesses low, but it came closer in all five tests.

| An average pair of readers | Found | Really left | The usual sum (off by) | This app (off by) | Its range held |
|---|---|---|---|---|---|
| Technical paper, 22 people ([Wohlin and others, 1995](https://www.wohlin.eu/stvr95.pdf)) | 18 | 20 | 10 (14) | 15 (9) | 81% |
| Parking garage plan, 15 people ([Regnell and others, 2000](https://lup.lub.lu.se/search/files/2596645/777880.pdf)) | 11 | 19 | 9 (12) | 10 (9) | 70% |
| Cash machine plan, 15 people (same study) | 12 | 17 | 10 (11) | 12 (6) | 93% |
| First bug hunt, 50 people ([Baum and others, 2019](https://doi.org/10.6084/m9.figshare.5808609)) | 13 | 9 | 4 (7) | 8 (5) | 82% |
| Second bug hunt, 49 people ([Gonçalves and others, 2022](https://doi.org/10.5281/zenodo.5653341)) | 4 | 18 | 1 (17) | 3 (15) | 10% |

"Off by" is the average miss of one guess, high or low. The range is meant to hold four times in five. One guess can be far off, so trust the range and not the middle.

The app has three settings. They come from the first three rows and from [50 student essays that ten people each corrected](https://aclanthology.org/P15-1068/). Each of those three rows was scored with all three settings worked out without it. The bug hunts play no part in the settings, though we had seen their results before we let the two readers differ in how much they catch. In the second one, 19 of the 49 people found nothing at all.

When two readers share no mistake there is nothing to count with, so neither the usual sum nor the app gives a number, and those pairs are left out of the table. That is few pairs in most rows, but three in four in the second bug hunt.

`uv run --with numpy python3 study/check.py <data folder>` reproduces the table in a few seconds, along with what our first version said. That version was fitted only to the essays, where a mistake counted if half the other readers marked it. That quietly left out the hard ones. On the first three rows it guessed about a quarter to a third of what was really left, so we replaced it.

**What it cannot do**

- **It can be fooled by skimming.** Two people who only glance at a page agree on the easy mistakes, and that looks like proof. With both readers in one test cut down to the obvious mistakes, the app guesses one or two on average when 9 are left. So it times both readers and says so when somebody rushed.
- **It cannot help readers who barely look**, as the last row shows.
- **It guesses high when careful readers have left little.** On short pages from the essays it says 4 when 2 are left, and the usual sum comes closer.
- None of the tests was a flyer. The sample flyer keeps its own running score on real visitors, shown once there are ten.
- On a short page the range is wide. "About 3" can mean 0 to 10.

## Why the marks stay sealed

The sum only works if the readers worked blind, so the rule lives in the database and not in the page.

- Each browser makes its own random reader key and sends it as a request header. Postgres stores only its hash.
- Row level security returns another reader's marks only to someone who has handed in their own. Before that the reply is an empty list. The "Ask for its marks anyway" button on the sample makes that request for you and shows the reply.
- Marks and seal are written in one step, so there is no draft to leak. Handing in again changes nothing, and a third reader is turned away.
- The sample flyer follows the same rule in the database, but neither its answers nor the AI's marks are a secret: both are in this repo, and in a recorded copy the page uses when the database is asleep.

The rules are in [`migrations/`](migrations). `scripts/check-sealing.mjs` attacks them on a deployed backend with 34 checks.

## Built with AWS Amplify and an AI coding agent

- **Amplify Gen 3** hosts the page, runs the managed Postgres and its Data API, and applies the migrations on every deploy.
- **The `aws-amplify` skill** from the AWS Agent Toolkit was installed in Claude Code and used throughout. [`docs/agent-toolkit`](docs/agent-toolkit) has the install output and a checksum of every file in the skill version used.
- The sample's first reader is GLM-5 on Amazon Bedrock. Its marks are in [`src/recorded-readers.json`](src/recorded-readers.json), unedited. The app itself makes no AI calls.

What the skill changed in the build:

- `migrations/`: grants, row level security and a policy for every table, and helper functions kept in a `private` schema the Data API does not serve
- `vite.config.ts`: how the backend's address and public key reach the browser
- `amplify.jsonc`: `spa_fallback`, without which every shared link opened to "not found"

## Run it

Needs Node 22.12, pnpm and AWS CLI 2.43 or later.

```bash
pnpm install
pnpm test
aws amplifygen3 create --name <your-app>
aws amplifygen3 deploy            # to preview
BACKEND_URL=... BACKEND_KEY=... pnpm check:sealing
```

`aws amplifygen3 backend info --env preview` prints the address and the publishable key for the last line.

To change the sample flyer, edit `src/sample-body.txt` and the list in `scripts/make-sample.mjs`, then write a new migration.

## The demo video

[`video/film.mjs`](video/film.mjs) films the live app one frame at a time in a headless browser and times the clicks to [`video/narration.json`](video/narration.json). The second reader opens the page from a second address of the app, so it has its own storage and its own key. `video/voice.py` makes the narration with ElevenLabs, and `video/make.sh` films in three parts and adds the voice.

## Licence

MIT
