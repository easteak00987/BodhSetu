# Security and privacy

LectureBridge runs only on your own computer for now. It has no accounts yet, so do not put it on a public server.

## Where your data goes

- Lecture files, transcripts and the database stay on your computer.
- The sound is sent to OpenAI in short pieces to make the captions, together with the course name and lecture title. The upload form says that the sound is sent.
- The API key lives in `.env`, which git ignores. It never reaches the browser.
- Transcript text is never written to the logs.

## Report a problem

If you find a security or privacy problem, such as a leaked key or a way to read someone else's lecture:

1. Open the **Security** tab of this repository and choose **Report a vulnerability**. Only the owner can see that report.
2. If you do not see that button, open an issue that says you want to report a problem in private. **Do not write the details in the issue.**

For an ordinary bug, open a normal issue.
