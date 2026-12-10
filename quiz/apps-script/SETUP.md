# Setting up the quiz's Sheet (about 10 minutes, once)

1. **Make a Sheet** in your Google account, named something like *Invention quiz votes*. Leave it empty: the script adds
   a `responses` tab with a header row on the first vote.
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

**What a row holds:** one row per vote (a deal of twelve): the time, the vote's id, the deck and its version, the
reader's random browser id (the same across a reader's deals), the 12 cards shown (in order), the top three (best
first), the bottom three, whether the bottom step was skipped, what mattered most in the top three (`asked`, `works`,
`surprise` or `fun`), whether the reader plays drums (`yes`, `bit` or `no`), whether it was a test, and where the reader came from (`src`: the
link's `?src=` value, such as `hn`, or else the referring site, such as `smus.com`; blank when neither is known; added
9 Dec 2026 as the last column, and the script extends an older sheet's header by itself). The page sends a
vote in up to three parts (top, then bottom, then the two answers), so a reader who leaves early still counts; the
script writes the later parts into the row the top three made. Blank means not answered. Nothing else: no IP address,
no name, no email. (A `votes` tab from before 8 Dec 2026, one row per part, holds only test votes.)

**Limits:** Apps Script handles a modest number of requests at once; a burst of traffic can drop some votes (the page
doesn't retry). Anyone can post to the URL; the script rejects anything that isn't shaped like a vote, and repeat or
junk votes can be dropped at analysis by reader id.
