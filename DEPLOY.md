# DEPLOY.md: steps for the maintainer

Nothing has been deployed, committed, or submitted by the build agent. Deadline: **15 Jan 2027 23:59 PST** (16 Jan 2027, 13:29 IST).

## 0. Before spending time
1. Open the Rules tab: https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas
2. Confirm India residents are eligible and check the Social Good category, team rules and judging criteria. Note what you find in your own words. Stop here if not eligible.

## 1. Local check
```bash
cd ~/workspace/amplify-dawaisaathi
export npm_config_cache=$PWD/.npm-cache TMPDIR=$PWD/.tmp
npm install --legacy-peer-deps
npm test && npm run build
npm run preview   # open the printed URL on a phone-width window
```

## 2. AWS account and Builder Center
1. Sign in to your AWS account (or create one) and to AWS Builder Center (https://builder.aws.com) with the profile you will submit under.
2. Join the hackathon from the page above.

## 3. Agent Toolkit skill (hackathon proof)
The command below comes from the brief. Check it before you run it.
```bash
aws agent-toolkit --help          # confirm the subcommand exists in your CLI version
aws agent-toolkit add-skill --help
aws agent-toolkit add-skill --skill-name aws-amplify
```
If `--help` shows different syntax, follow the current AWS docs instead and record which page you used. Capture proof: terminal screenshot or log showing the command and its output, with date. Do not paste credentials.

## 4. GitHub repo
```bash
cd ~/workspace/amplify-dawaisaathi
git init && git add -A && git commit -m "DawaiSaathi: Hindi medicine-strip helper"
gh repo create pintu544/dawaisaathi --public --source=. --push \
  --description "Hindi-first medicine strip helper: expiry alerts, dose tracking, WhatsApp caregiver share"
gh repo edit pintu544/dawaisaathi --add-topic aws-amplify --add-topic react --add-topic typescript --add-topic hindi --add-topic accessibility --add-topic social-good
```
Add the live URL with `gh repo edit --homepage <url>` after step 5. Check with `gh repo view`. Confirm the git identity is the maintainer <64580363+pintu544@users.noreply.github.com> first.

## 5. Amplify Hosting
Option A (console, simplest): Amplify console > Create new app > GitHub > pick the repo and `main`. It reads `amplify.yml` (build output `dist`). Deploy.

Option B (Amplify Gen 3 CLI): run `npx ampx --help` and the current Amplify docs to confirm whether `amplifygen3 create` / `deploy` exists in your version, then use what the docs show. Verify it before relying on it.

OCR: deploy `ocr-proxy/` Lambda first (see `ocr-proxy/README.md`; key+endpoint in Lambda env only), then set `VITE_OCR_ENDPOINT=<Function URL>` in Amplify environment variables and redeploy.

## 6. Verify the live URL
```bash
curl -sI <LIVE_URL> | head -1                 # expect 200
curl -s <LIVE_URL>/sw.js | head -3            # service worker served
```
In a phone browser: pick all 3 samples, confirm the red/amber/green badges, tap लिया/छूटा, check adherence %, सुनिए, copy and WhatsApp share. Reload with airplane mode on to check the offline shell.
Note: sample expiry dates are relative to today (expired = 3 months ago, expiring soon = this month, OK = +8 months), so the three expiry states show correctly whenever the video is recorded or judged.

## 7. Video
Record using `VIDEO_SCRIPT.md` (under 3 minutes). Upload per the Rules tab (YouTube/Vimeo or as required).

## 8. Article
Fill every `[CONFIRM AFTER DEPLOY]` placeholder in `ARTICLE.md` with real values, then publish on Builder Center as the Rules tab requires.

## 9. Submit
Submit under **Social Good** before 15 Jan 2027 23:59 PST: live URL, repo URL, video, article, and Agent Toolkit proof. Re-open the submission afterwards and check every link.
