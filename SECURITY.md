# Security and privacy

BodhSetu runs only on your own computer for now. It has no accounts yet, so do not put it on a public server.

## Where your data goes

- Lecture files, transcripts and the database stay on your computer.
- The sound is sent to OpenAI in short pieces to make the captions, together with the course name, course words and lecture title. The upload form says that the sound is sent.
- If you press "Suggest corrections", the lines around doubtful words are sent to OpenAI too. Nothing is sent before you press it.
- Slide PDFs are read on your computer and are not saved.
- A review link opens one lecture for anyone who has it, until it ends or you cancel it. Only a hash of the link is stored.
- The API key lives in `.env`, which git ignores. It never reaches the browser.
- Transcript text is never written to the logs.

## Report a problem

If you find a security or privacy problem, such as a leaked key or a way to read someone else's lecture:

1. Open the **Security** tab of this repository and choose **Report a vulnerability**. Only the owner can see that report.
2. If you do not see that button, open an issue that says you want to report a problem in private. **Do not write the details in the issue.**

For an ordinary bug, open a normal issue.
