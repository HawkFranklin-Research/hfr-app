# SD-198 study release contract

The React app is prepared for an independent `sd198_25class` study. Production Firebase changes belong to the deployment agent. Keep the existing response records and project IDs stable.

## Study data

- Create `projects/sd198_25class` with `name`, `shortDescription`, and study-specific `consentText`.
- The client accepts a total score from 90% through 105%, inclusive, across the 25 options. It blocks submissions outside that interval. This is a frontend validation rule; if the interval must be enforced against direct Firestore writes, add server-side validation during deployment.
- Seed 422 documents in `projects/sd198_25class/questionnaire/{caseId}`. Use stable, opaque `caseId` values. Each item needs `prompt`, `helper`, `type: "probability_grid"`, `images: [url]`, and the same canonical array of 25 class names in `options`.
- Keep true labels and source filenames out of the public project document, questionnaire document, image object path, and download URL. Put the case ID to true-label mapping under `studyGroundTruth/sd198_25class/items/{caseId}` or another server-only location. Local Firestore rules allow admin reads of `studyGroundTruth` and deny client writes.
- The existing `derma_ai` image conversion and URL migration are out of scope. Retiring that study is a separate database operation; do not delete its historical responses.

## Image delivery

- Verify the Firebase project and actual Storage bucket before any upload. The sample environment file and existing case URLs refer to different bucket suffixes.
- Use compressed, clinically reviewed, versioned image variants alongside archived originals. Cache headers apply to the immutable variants only.
- The client displays the current image directly and warms at most two upcoming case images with normal browser image requests. There is no Cache API dependency.

## Response revisions and release order

- Initial responses stay at `responses/{uid}_{projectId}_{questionId}` and remain immutable under the local rules.
- A changed score creates an append-only document at `responseRevisions/{revisionId}` with `responseId`, `uid`, `projectId`, `questionId`, `answer`, and server `submittedAt`. It must point to an existing response owned by the same approved clinician.
- The app reads `responseRevisions` when a study opens. Audit and deploy the local Firestore rules before releasing the new frontend, or the study load will fail with permission denied.
- Admin CSV export includes original submissions and every revision with attempt number and latest flag. Check that live rules and exports agree before inviting clinicians.
- Verify on a phone and desktop: pinch/double-tap zoom, pan, swipe, case selection, resume after closing the browser, first submission, revision, and export. Test with a dedicated approved clinician account.
