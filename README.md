# Still Hiding

Two people proofread the same page without seeing each other's marks. How much they overlap tells you how many mistakes **neither** of them found.

It is for whoever signs off a flyer, menu, program or form before paying to print it. "Two of us have read it" sounds safe. This puts a number on what is left.

## Try it

**[still-hiding.amplify.app](https://still-hiding.amplify.app)** · [demo video, 2 minutes](https://youtu.be/XVt5BC1hWVw)

Open the app and check the sample flyer. An AI has already proofread it. Tap every word that looks wrong, hand in your marks, and you see:

1. what you found, what the AI found, and what you both found
2. an estimate of how many mistakes you both missed
3. the mistakes themselves, because on the sample we planted them and know the answer

Then paste a page of your own and send the link to one other person. There are no accounts.

## How the estimate works

If two people work separately and keep finding the same mistakes, there are probably not many others. If they keep finding different ones, there must be more. George Pólya worked out the sum for proofreaders in 1976 ("Probabilities in Proofreading", *American Mathematical Monthly* 83). Biologists use the same idea to count fish.

The usual sum assumes every mistake is equally easy to see, and people do not work that way. We tested it on ten people who had each corrected the same 50 essays ([Bryant and Ng, 2015](https://aclanthology.org/P15-1068/)). It guesses too low, so this app uses a version fitted to what those people really missed.

| Average miss | Short pages, about 10 mistakes found | Whole essays, about 50 found |
|---|---|---|
| Assume nothing is left | 2.1 | 10.2 |
| The usual sum | 1.8 | 6.9 |
| This app | 1.5 | 4.5 |

Those are results on readers and essays the numbers were not fitted on. `python3 study/check.py <data folder>` reproduces them in under a minute; the script says where to get the data.

**What it cannot do**

- **It can be fooled by skimming.** Two people who only glance at a page agree on the easy mistakes, and that looks like proof. With both readers cut down to the obvious mistakes, the app guesses less than 1 on average when about 9 are left. So it times both readers and says so when somebody rushed.
- The test data is grammar mistakes in essays by students learning English. Flyers may behave differently. The sample flyer keeps its own running score on real visitors, shown once there are ten.
- On a short page the range is wide. "About 2" can mean 0 to 5.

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
