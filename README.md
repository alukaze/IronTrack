# Iron Homework

Iron Homework is a local-first progressive web app for assigning lifting sets like homework. It is intentionally not a store-published native app: put these static files in a GitHub repository, serve them with GitHub Pages, open the resulting URL on an iPhone, and choose **Add to Home Screen → Open as Web App**. The included manifest, iPhone metadata, icon, and service worker make it behave like a standalone app after installation.

## GitHub-to-iPhone setup

1. Create a GitHub repository and upload the contents of this folder to its root.
2. In GitHub, open **Settings → Pages**, choose **Deploy from a branch**, select the branch and `/ (root)`, then save.
3. Open the GitHub Pages URL in Safari on the iPhone.
4. Tap Share → **Add to Home Screen**, keep **Open as Web App** enabled, and tap Add.
5. Open Iron Homework from the new icon. After the first successful load, the interface is cached for offline use.

GitHub Pages is only the delivery path for the app files. Your plan, reps, and workout history stay in the iPhone browser's local storage and are not uploaded to GitHub.

## Progression behavior

- The plan has three shared days: Push, Pull, and Legs. The cycle can repeat without maintaining duplicate day 4–6 plans.
- Every exercise is tracked as Set 1, Set 2, Set 3.
- Set 1 is the progression set. If its target is 7 reps and you complete at least 7 twice, it advances to 8 reps, then 9, then 10.
- Sets 2 and 3 stay at the rep ceiling, which defaults to 10, and do not progress independently.
- Once Set 1 reaches 10 reps twice, the next workout asks for one higher Set 1 weight. The old Set 1 weight becomes Set 2, and the old Set 2 weight becomes Set 3.
- A newly added Set 1 weight is a test: log the reps you actually complete, and that becomes the new Set 1 target.
- If Set 1 misses its target, that target repeats next time.

All plan data and history are stored in the browser's local storage. Use Settings → Export backup before moving to another phone.
