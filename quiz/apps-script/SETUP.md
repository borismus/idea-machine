# Setting up the quiz's Sheet (about 10 minutes, once)

1. **Make a Sheet** in your Google account, named something like *Invention quiz votes*. Leave it empty: the script adds
   a `votes` tab with a header row on the first vote.
2. **Add the script.** In the Sheet: Extensions → Apps Script. Delete what's in `Code.gs`, paste this folder's
   `Code.gs`, and save.
3. **Deploy it as a web app.** Deploy → New deployment → the gear → *Web app*.
   - Execute as: **Me**
   - Who has access: **Anyone**

   Deploy, approve the permissions it asks for (it only touches this Sheet), and copy the **Web app URL**
   (`https://script.google.com/macros/s/…/exec`).
4. **Point the page at it:** put the URL in `quiz/config.js` as `window.QUIZ_ENDPOINT`. The URL isn't secret: every
   reader's browser sees it.
5. **Check it:** open `quiz/?test=1`, vote once, and look for a row in the Sheet with `test` = 1. Test rows are never
   counted. Then open `<web app URL>?deck=c84768&ver=1` in a browser: it should answer `{"n":0,…}` (test votes don't count).

**Changing the script later:** Deploy → Manage deployments → edit the existing deployment → *New version*. That keeps
the same URL. (A *new* deployment gets a new URL, and the page would need the new one.)

**What a row holds:** time, `top` or `bottom`, the vote's id (pairs a bottom row with its top row), the deck and its
version, the reader's random browser id, the 12 cards shown (in order), the picks (best first for `top`), whether
the bottom step was skipped, and whether it was a test. An `about` row (optional, after the bottom step) holds instead
what mattered most in the top three (`asked`, `works`, `surprise` or `fun`) and whether the reader plays drums (`yes`,
`bit` or `no`), either of which may be blank; it shares the vote's id. Nothing else: no IP address, no name, no email.

**Limits:** Apps Script handles a modest number of requests at once; a burst of traffic can drop some votes (the page
doesn't retry). Anyone can post to the URL; the script rejects anything that isn't shaped like a vote, and repeat or
junk votes can be dropped at analysis by reader id.
