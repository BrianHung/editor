// What the `/react` entry and the tests share with the root, reached there as `#internal` (package.json `imports`). Not API.
export { reviewBaseOf } from "./review";
export { diffBlocks, type ReviewChange, type ReviewRange, type TextChange } from "./diff";
