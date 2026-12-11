TamoNest respects your privacy. This policy explains what data TamoNest stores, how browser permissions are used, and your control over your data.

## 1. Local-First Data Storage


By default (Free mode), **TamoNest works 100% locally in your browser**. We do not require an account, and we do not collect, track, or sell your browsing history or personal data.

All productivity data is stored locally using `chrome.storage.local`:
- Quick tasks and completion status
- Pomodoro timer state and completed session count
- Selected theme preferences and per-website theme profiles (hostnames only)
- Virtual Pet name, XP, and level
- Reminder toggle preferences

## 2. Optional Cloud Sync (Pro Accounts)

If you voluntarily sign in to enable Cloud Backup & Sync:
- Your email address and authentication token are used solely to verify your account and sync your TamoNest productivity snapshot.
- Passwords are never stored locally inside the extension.
- You can sign out at any time from the TamoNest Settings page to immediately clear your local session token.

## 3. Why TamoNest Requests Each Permission

## 3. Why TamoNest Requests Each Permission

| Permission | Purpose |
| :--- | :--- |
| **`storage`** | Saves your tasks, themes, website profiles, pet progress, and reminder settings locally. |
| **`alarms`** | Runs your Pomodoro timer and Water / Eye-Rest reminders reliably in the background. |
| **`notifications`** | Displays desktop alerts when a Pomodoro session or health reminder completes. |
| **`tabs`** | Detects the active tab's hostname and syncs theme updates across open tabs. TamoNest never records or transmits your browsing history. |
| **`scripting`** | Injects TamoNest's bundled theme and virtual pet script into already-open tabs so themes apply instantly without forcing a page reload. |
| **Host Permissions (`http://*/*`, `https://*/*`)** | Allows you to apply glass themes, custom fonts, and display your floating Virtual Pet on any website you choose to style. |

## 4. Third-Party Sharing

TamoNest does **not** sell, rent, or trade user data to advertisers, data brokers, or analytics networks.

## 5. Data Deletion

You can clear all locally stored TamoNest data at any time by uninstalling the extension from your browser or removing individual website profiles and tasks inside the extension.

## 6. Contact

For privacy questions or support, please open an issue on the official GitHub repository.