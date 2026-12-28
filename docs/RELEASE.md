# How every Atlas update ships

Atlas should never crash and should get about 5% better with every update.

## 1. Nothing ships unless the gate passes
Run `tools/test/release_check.sh`. It checks:
- every script parses
- the golden questions (Atlas answers them correctly, with sources)
- no light text on light backgrounds
- phone layout without errors
- map layers draw
- phone, iPad and desktop flows (property sheet, Assemble, menus)
- Atlas working the map from the chat

If any step fails, the update does not go out.

## 2. Built so it can't fall over
- Every panel draws inside its own safety wrapper. One broken part shows a short note and the rest keeps working.
- Every error is logged on the device (`atlas.problems`).
- Data that fails to load is retried once on its own, then shows a clear "Try again". Atlas never shows a blank screen.
- Optional data (planning layers, reviewed facts, Google 3D) loads after Atlas opens. If it fails, Atlas says so in plain words and carries on without it.
- No count ever shows a false 0 while data is loading.

## 3. Every update makes Atlas about 5% better
Each update carries at least one of each:
1. **Easier:** one fewer tap, screen or confusing word in a real flow someone used.
2. **Smarter:** a new kind of question Atlas answers well, added to the golden questions so it stays answered.
3. **More complete or reliable:** a data gap closed, or a failure path made safe, with the before and after numbers.

Each update records what got better and by how much: golden questions passing, data coverage percentages, and steps per task.
