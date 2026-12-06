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

- The first workout uses every listed weight for the configured back-off rep target, which defaults to 10.
- After all baseline sets reach the target, every weight moves up by the configured jump, which defaults to 5.
- The new heaviest set is a test set. The app asks you to log what you actually did.
- If you log 5 reps, the next homework target becomes 6. It rises by one rep per completed workout until the back-off target is reached.
- If the target is missed, it repeats next time. Once the target is reached, the app advances to the next weight jump.

All plan data and history are stored in the browser's local storage. Use Settings → Export backup before moving to another phone.
