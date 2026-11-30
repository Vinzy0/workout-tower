# Tower study notes

## How the app works

A **preset** is a reusable list of exercises. A **session** is one workout from that list, with the sets actually logged. A session starts as a draft and counts toward the weekly goal once it is finished. The app saves sessions, presets, goal changes, and settings in IndexedDB, the browser's local database, through Dexie. Android runs the same React app inside Capacitor's WebView, an embedded browser.

## Main data flow

1. [Home](../src/screens/Home.tsx) starts a workout through [`startSession`](../src/data.ts). It resumes a draft for the selected preset or saves a new one with the first set for each exercise filled in from history or exercise defaults.
2. The [Workout screen](../src/screens/Workout.tsx) updates its React state as you edit and saves each change through [`storage.putSession`](../src/platform/storage.ts). Finish saves the session as complete and records the finish time before opening the summary.
3. Home subscribes to sessions and goal history through Dexie's `useLiveQuery`. It passes the finished session dates, goal changes, and current time to [`computeTower`](../src/core/tower.ts), then draws the result.
4. When Drive is connected and available, finishing a workout can trigger [sync](../src/sync.ts). The web app can merge Drive records into IndexedDB and upload the merged data. The local workout has already been saved by that point.

## The three hardest parts

### 1. Making a draft quick to log and easy to resume

The workout screen loads the saved session into React state so the wheels respond immediately. It saves edits as you go so you can resume the draft. A new workout starts with one set per exercise. When you add another, `nextSet` prefers the same set number from the most recent finished session for that exercise, then the previous set in the current workout, then the exercise defaults. See [session actions](../src/data.ts) and the [workout editor](../src/screens/Workout.tsx).

### 2. Rebuilding the tower week by week

`computeTower` groups finish times into weeks that start on Monday in the device's local time. It applies the goal in effect at the end of each past week and the goal in effect now for the current week. A hit adds a block. A missed past week can spend a shield, crack the tower, or cause a collapse, depending on the tower's state. The current week can add a block as soon as it hits the goal. A miss is evaluated after the week ends. The function takes `now` as an input so [tower tests](../src/core/tower.test.ts) can check fixed dates.

### 3. Resolving a sync conflict

[Drive sync](../src/sync.ts) uses one JSON file in Drive's app data folder. During a regular sync, [`mergeDumps`](../src/core/merge.ts) keeps records with distinct IDs and uses the newer `updatedAt` when both copies have the same ID. Ties keep the local record. A deleted session stays in the data as a record marked `deleted`, so the deletion can travel to another device and the session can be hidden there too. Two edits to different fields of the same record still compete for one winning version. The [merge test](../src/core/merge.test.ts) covers distinct IDs and a conflict with different timestamps.

## Interview questions

1. **What problem does Tower solve?** It lets you log home-gym sets one-handed and see consistency as a tower that grows when you meet your weekly goal.
2. **What did you build yourself?** I built Tower solo, including the design, logging flow, streak tower, and Android packaging and CI.
3. **How does a workout survive a reload?** Edits save to IndexedDB through Dexie. Starting the same preset resumes its unfinished session.
4. **Where do the initial weight and rep values come from?** The first set uses the first set from the most recent finished workout containing that exercise, or the exercise defaults.
5. **Why derive the tower from history?** The calculation uses the same inputs after you finish, delete, or restore a workout. There is only one set of records to keep up to date.
6. **What happens if I change the goal midweek?** The current week uses the latest goal. Past weeks use the goal in effect when each week ended.
7. **How do you test the streak rules?** Call `computeTower` with fixed session dates, a goal history, and a fixed `now`, then assert the resulting blocks and streak state.
8. **What happens when the same workout has different copies on two devices?** The newer `updatedAt` wins for the entire record. Equal timestamps keep the local copy.
9. **What happens if Drive sync fails?** The workout stays saved locally. Sync records the error so the web app can show the sync status.
10. **How do the web and Android builds share code?** Vite builds the React app for GitHub Pages. Capacitor bundles the web build inside Android, and platform helpers handle things like haptics and the Android back button.
