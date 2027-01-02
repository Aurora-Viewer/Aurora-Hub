# Aurora Hub: what it does

This is the current state of every decision about the hub's features. When a
decision changes, change this file in the same pull request. How the hub looks is
in [DESIGN.md](DESIGN.md).

Every page is drawn in the [mockup](https://claude.ai/artifact/LDoCv7qU23m3QbEYfCHbPS).
Its names, numbers, versions and dates are made up and may differ between pages:
only the functions, the rights, the steps and the look count.

## 1. Purpose

One place where Second Life residents report problems, suggest ideas and follow
what becomes of them, and where the Aurora team decides and organises its work.

It replaces:

| Today | On the hub |
|---|---|
| The Fider feedback board | Problems and Ideas |
| The GitHub bug form, for users | Problems |
| The Discord tickets ("Contact us") | Contact the team |
| It's a Plan, for the team's tasks | Tasks |
| Crash reports sent as GitHub issues | Crash reports |
| The website's current editor | Blog & News |

GitHub stays the developers' workshop: code, pull requests, and the issues the
team decides to work on. The hub opens those issues; residents never need GitHub.

The first problem to solve is duplicates. Search comes before posting, similar
posts are suggested while people write, and one post gives one GitHub issue at
most.

## 2. Words

- Residents read plain words: "problem", not "bug report"; "Me too" (problems) and
  "I want this" (ideas), not "upvote"; "Post", not "submit". No "CI", "checks" or
  "merge" on resident pages. Team pages may use precise terms, still short.
- The hub's object in Second Life speaks in the resident's **local chat**. Resident
  pages never say "IM": they say "a message in Second Life" or "check your local
  chat". Team pages may say "in-world message".
- Taking work for yourself is always "I'll take it". "Claim" and "Assign to me" are
  not used.
- The interface is in English, French and Japanese.

## 3. Accounts and sign-in

- Every account starts with Second Life. The resident types their username, and the
  in-world object "Aurora Hub Login" says a 6-digit code in their local chat. The
  code is valid for 10 minutes, works once, and only in the browser that asked for it;
  only the newest one works. The hub never asks for a password or an e-mail address.
- **Anyone can type anyone's name**, so what a stranger does must not keep an avatar out. Whoever asks
  gets 3 codes an hour and 6 a day for one avatar, those that served not counted, and five wrong
  codes make them alone wait until the code is over. "Whoever asks" is a browser where this
  avatar signed in before, which has codes of its own; or else a home, by its address. All those the hub
  does not know get 6 an hour and 12 a day together, so that nobody is sent code after code.
- A browser is known by a random mark that it keeps for a year after the last sign-in there. The
  mark signs nobody in, and the hub has another fingerprint of it for each avatar: nothing says that two
  of them share a browser. Addresses stay in the memory of the server, for a day, then they go.
- The object calls the hub, never the other way round: it has no address that a restart of
  its region would change ([LOGIN_OBJECT.md](LOGIN_OBJECT.md)). When it does not answer, the
  page says so.
- GitHub is never a way to sign in, because such an account could not be tied to an
  avatar. It is linked later, from the profile, to ask for reviews of pull requests.
- The object also gives the avatar's key (UUID). The hub keeps it and never shows it. It says too
  when the account was made and whether it has payment info on file, as any profile does: only
  for the first posts of new accounts (5.2).
- **Visitors** read problems, ideas and posts without an account. "Me too", "I want
  this", Follow and the comment box lead to Sign in; nothing is counted before.
  After the code, people are back on the page they came from, with nothing more to press:
  someone who pressed "Me too" or Follow finds it done, and someone who wanted to comment is in
  the comment box.

### Sessions

- One server-side session per sign-in. The cookie holds a random value only
  (HttpOnly, Secure, SameSite=Lax) and the server keeps its hash.
- A session ends by itself after 30 days without a visit. A role change applies to open sessions at
  once, and so does a block (7.1): whoever is blocked stays signed in, and only reads.
- Profile › Settings has **"Where you're signed in"**: one line per session with the
  kind of device, the browser and system, the country, and the last use. The country is that of
  the time zone the browser gave at sign-in: no address is looked up nor kept. This device
  comes first. Each other line has "Sign out", which works at once; "Sign out
  everywhere else" asks once. It never shows the IP address, the cookie or an
  identifier.

### Profile

- Profile photo: the Second Life profile picture by default, an upload, or none. An upload is made
  a square of 256 px, and the one before can be put back for an hour. The Second Life picture
  comes later: the hub cannot fetch anything from outside today.
- Tabs for my posts, what I follow, and settings; "My requests" (section 9). My posts show those
  that wait for a moderator too. A star put out stays in the list until the page is left, so
  that it can be pressed again.
- Settings: messages in Second Life on or off, let the team contact me about my
  posts, show adult content, linked GitHub account (8.2), AI agents. A setting is on the page only
  once what it changes exists.
- Download my data (one file, with their private requests, their pull requests, their agents, and what
  they wrote in the Team feed and for the blog).
- Delete my hub account: it asks once. Votes, follows, the photo and every session go, and so do the
  posts nobody else ever saw and the comments the team hid; the other posts and comments stay,
  signed "deleted account", those of the Team feed too. Their posts of the blog stay under the name
  of the Aurora team. The only founder cannot: someone else becomes one first.

## 4. Roles and rights

Roles, in order: Visitor, Resident, Tester, QA team, Moderator, Community manager,
Developer, Project manager, Founder.

- **The team** means QA team, Moderator, Community manager, Developer, Project
  manager and Founder. A Tester is a community volunteer who gets the betas.
- **Project manager**: everything, except the founders' two pages (Settings, Members &
  roles). The project manager cannot change roles.
- **Founder**: everything. The role is locked.

Everyone signed in can post, vote, comment, ask for reviews of their own pull
requests (with a linked GitHub account), and read through the API. The default
rights beyond that, which founders can change per role:

| Right | Tester | QA team | Moderator | Community manager | Developer | Project manager |
|---|---|---|---|---|---|---|
| Test bench | tests asked of them | all | – | – | all | all |
| Team calendar | – | yes | yes | yes | yes | yes |
| Releases and GitHub activity | – | yes | yes | – | yes | yes |
| Crash reports | – | – | – | – | yes | yes |
| Moderation queue | – | – | yes | yes | yes | yes |
| Private requests | – | – | yes | yes | – | yes |
| Merge duplicates | – | – | yes | – | yes | yes |
| Change a post's status and labels | – | – | yes | – | yes | yes |
| Link a post to GitHub | – | – | – | – | yes | yes |
| Approve problems, approve ideas | – | – | – | – | yes | yes |
| Take work yourself | – | – | – | – | only when the switch is on (7.2) | yes |
| Assign work to others, highlight | – | – | – | – | – | yes |
| Manage tasks, see the archive | – | – | – | – | yes | yes |
| Set task priority | – | – | – | – | – | yes |
| Manage epics | – | – | – | – | – | yes |
| Manage labels | – | – | – | – | – | yes |
| Create tests and choose testers | – | – | – | – | – | yes |
| Answer pull request reviews | – | – | – | – | – | yes, except the locked ones (8.3) |
| Blog & News: draft, publish, delete | – | – | – | yes | – | yes |
| Write through the API | – | – | – | – | yes | yes |
| Settings; Members & roles | – | – | – | – | – | founders only |

The Team feed (7.10) comes with every team role and is not a switch.

- Residents and testers have no switches: more than their part comes with another role.
- A right is a switch on the site once what it opens exists.
- Three rights are nothing alone: merging needs the moderation queue, approving needs the right to
  change a status, and creating tests needs the Test bench. Their switch stays off, and says why, as long as the other one is.
- The moderation queue comes with the right to hide what is published, and to block someone (7.1). What someone of the
  team wrote is hidden, and shown again, by a project manager or a founder only. Nobody hides or
  shows again what is their own.

The team menu shows only the pages a person's role opens. A page someone cannot
open says so in plain words. The server checks every right again: hiding a button is
never the protection.

**Maintenance**: with one switch in Settings, founders let residents only read. It is for the time
before the import (section 12), or for a repair. The real hub starts with it on, until a founder opens it.

- Residents and visitors see everything, and cannot post, vote, comment, change a comment, write to
  the team or ask for a review. They can still follow, remove their own comment, report what others
  wrote, answer a test the team asked of them, and change their own profile. Testers and the team go on as usual.
- One line on top of every page says so, to everyone: the residents and visitors read what they
  cannot do, the others that it is for residents. Buttons that would be refused are not there.
- What someone was writing when it started is refused, and stays on their page.

## 5. Problems and ideas

### 5.1 Lists

- The home page opens on Problems, with Ideas beside it, a search box, and one small
  sort menu. Search covers both.
- **Search** wants every word, in the title or the text. A piece of a word is enough, and so is another
  form of it: "telep" and "teleports" find "Teleport". A sign alone, or one letter, shows the whole
  list.
- **By number**: "14", "#14" or its address puts the post with that number first, or the one it was
  merged into. It is the number of the hub, never the one of GitHub. When no post of the list has
  "#14", the page says just that.
- When no post has every word, the page says so, leads to the other list when that one has a match, and
  shows the closest posts of its own list, four at most. The way to post comes after them. A word that
  no post has does not count: it may be typed wrong.
- Each row: the vote box on the left with its count, then the title, one short line
  (number, comments, status), and a one-line excerpt.

### 5.2 Posting

Two steps:

1. **Report a problem** or **Suggest an idea**, then the title. The title works as a
   search: the similar posts show right under it, four at most, each with a "Why" and its
   vote arrow. When one is "Very similar" and the person goes on, it is asked once: "Is it
   this one?", with "Yes, add my vote there" and "No, mine is different".
2. **Details**. A problem: what happened (required), how to see it too (optional),
   the Aurora version (optional, pasted from Help › About). An idea: the description
   (required), why it would help (optional). Pictures can be added to both.

- A second check runs on the full text before posting. If the person says it is the
  same, their vote and details go to the existing post as a comment. That goes for a post
  of their own too. A post they already said is different is not shown again.
- Similar posts are found by their words, the "Not planned" ones too. The AI (section 6)
  adds the ones that say the same thing in other words, or in another language.
- The author's own vote is counted, and they follow their post.
- From what is pasted as the Aurora version, only the version and the computer are kept:
  never the place in Second Life where the person was.
- What is typed survives a reload and a sign-in that ended. Leaving the page with something
  written asks first. Pictures have to be added again after a reload.
- A title has 120 characters at most, and one person posts 10 times an hour at most: a
  founder can change it. Moderators and up have no such limit.
- A wrong suggestion never blocks: anyone can still post.
- "Something else? Write to the team" leads to a private request (section 9).
- **Its author can correct a post** as long as it is "New", or still waits for a moderator: the
  title, the texts and the pictures, on a page of its own, from a link beside the text. Everyone
  then sees "edited" beside its date; the text of before is not kept. Once the team started on it, it
  does not change any more, since the work follows what it says: a comment says what is right. The AI
  looks at it again (section 6), and what a moderator said of the text of before does not count any
  more: whoever reported it can do it again (7.1). What is typed there survives a reload, without the
  pictures. Ten changes an hour at most for one person. Nobody else changes a post, not even the team.
- **First posts wait.** When the Second Life account is less than 7 days old and has no payment
  info on file, a post waits in the moderation queue until one of that person's posts is
  published. Three wait at most. The person knows it before posting, sees their own post, and
  the bell tells them what was decided. Nobody waits when the age of the account is unknown.
  A founder can change both numbers, or stop the waiting. It counts for the next post: those that
  already wait stay in the queue.

### 5.3 Text and pictures

- One editor everywhere: bold, italics, struck text, lists, links, quotes, code, and pasted
  pictures. Markdown works too, typed or pasted. It is what the hub keeps.
- A post or a comment has 6 pictures at most, of 4 MB each. The browser makes a larger one
  smaller before it is sent. A picture that moves becomes a still one. One person sends 200
  an hour at most.
- The person who posts a picture can mark it as adult content. Readers see it blurred,
  with a warning and a "Show" button. The AI may suggest the mark, and moderators then
  set it (7.1). A profile setting, off by default, shows such pictures at once.

### 5.4 Statuses

| Key | Problems | Ideas |
|---|---|---|
| `new` | New | New |
| `review` | Looking into it | Looking into it |
| `planned` | Planned | Planned |
| `working` | Being fixed | Being built |
| `fixed` | Fixed · next release | Built · next release |
| `released` | Fixed in 0.9.x | Available in 0.9.x |
| `declined` | Not planned | Not planned |

There is no "waiting for the reporter" status: a post often has many affected people,
and nothing closes by itself.

### 5.5 Progress, in plain words

A post shows its steps with their dates, the current one highlighted and the next
ones greyed. What the team said last is under the current one, what it said before is folded. The
steps are folded for the team, who reads the status among the facts of its own part, and on a phone.

| What happens on GitHub | What the hub says |
|---|---|
| The issue is created | "The team will fix this" / "The team will build this" |
| The issue is assigned | "A fix is being prepared" / "It's being built"; with a name once someone holds the post on the hub (7.2) |
| A linked pull request opens | "A fix is being prepared" / "It's being built" |
| It is checked and approved | "The fix is checked and approved" |
| It is merged and the issue closes | "Fixed! It comes with the next update" |
| A beta has it | "Testers can try it now in the beta" |
| A release has it | "Available in Aurora 0.9.x", with how to update |

- Progress moves by itself, live. Whoever may change statuses (section 4) can also move a
  post by hand, to any step but New. "Planned" is where the team says yes: only whoever may
  approve moves a post across it, either way. "In an update" asks which version.
- The hub moves a post when something changed on GitHub since it last looked. What the team did by
  hand meanwhile stays: GitHub never puts it back.
- "Checked and approved" and "Testers can try it" are lines between two steps, not statuses. Whoever
  follows the post hears of the beta, not of the approval. An approval that no longer counts leaves.
- An issue that is opened again takes its post back from "Fixed".
- The release is the first one that really has the change, not the first one after it. When an issue
  was closed by hand, without a pull request, a person says which version has it.
- A step a post went past without stopping has no date.
- What was just done by hand can be taken back by the same person, for an hour and as long
  as nothing came after it. Its news leaves the bell too. The words of an update or of a
  "Not planned" come back in their box, to be written better.
- "Post an update" lets anyone in the team who sees the team half of a post add one or
  two plain sentences to its progress. Followers are told.
- The GitHub number appears once, among the facts of the team's part, for developers.

### 5.6 Starting work

- "Start fixing" (problem) and "Accept idea" (idea) ask in place "Create the GitHub
  issue now?" with "Create issue" and "Cancel". The hub then creates the issue, with
  the post, its votes and a link back. The post is "Planned" from then on, or "Being fixed" when
  someone already holds it. An Undo follows: it closes the issue too.
- "It's already on GitHub" links the post to an issue that is open there, by its number or its
  address. A post has one issue, an issue one post: two posts with the same issue are merged.
- The issue has what the author wrote, never their name. A name after "@" or a number after "#"
  in it calls nobody and points nowhere. Pictures stay on the hub.
- When the hub has the post in English (section 6), the issue has the English title and text first,
  with "The text above is a translation by AI.", and what the author wrote under it.
- The button is there once GitHub is connected. What the team decides counts at once: when GitHub
  does not answer, the hub tells it later by itself, and says so on top of the team's part.
- "Fixed" leaves the issue open: the developers close it. A post merged into another one has its
  issue closed as a duplicate, and opened again when the merge is taken back.
- The same single question applies everywhere the hub creates an issue: a post, the
  moderation queue, a crash group, a task.
- When a post reaches the number of votes set in Settings (10 to begin with), the moderation queue
  asks the people who may approve it whether the team will do it (7.1). Nobody has to wait for that
  number.

### 5.7 Not planned

- Whoever may approve that kind of post can say "Not planned". The question opens in
  place: "Why not? Everyone reads this." **The reason is required.** An Undo follows.
  It is possible at every status before Fixed.
- Residents see the status, the date and the reason, signed "The Aurora team", never
  the name of the person. "Me too", comments and Follow stay open: "Me too still
  counts: the team can change its mind."
- The same people can reopen it in one press, back to "Looking into it".
- The post leaves the lists. Search still finds it, it stays in "My posts" and
  "Following", and it is suggested, with its reason, to anyone writing the same thing.
- Followers are told, with the reason.
- An open GitHub issue is closed "as not planned" with the reason as a comment, and its
  holder is freed. An issue closed as not planned on GitHub puts the post in the
  moderation queue with "Closed on GitHub. Why not?"; residents see nothing until a
  reason is written.
- It is allowed during a bugfix freeze: nothing new starts.

### 5.8 Questions from the team

- A team member can post a "Question from the team": a marked comment, pinned at the
  top of the comments while it has no helpful answer. One open question per post: a new one
  takes the place of the one that waited, which goes back among the comments.
- Everyone who follows the post or said "Me too" is told. Anyone signed in can answer.
- The answers are under their question. "This helps" on an answer marks it, tells its author,
  and unpins the question: it folds into one line among the comments. The post's status never
  changes because of a question.

### 5.9 Comments and following

- A post shows its 10 newest comments, the newest first, and "Show older comments" under them. The
  comment box comes before them, so a new comment appears right under it. The question that waits
  for an answer is above both.
- A comment by someone of the team carries "Aurora team".
- People change and remove their own comments only. A changed one says "edited". A removed one
  disappears for everyone at once; its author sees "You removed this comment" with Undo for an
  hour, then it is erased for good.
- A comment that a moderator hides (7.1) is gone for everyone else, with its pictures and its news,
  and counts no more. A hidden answer no longer helps: the question waits again. Its author still
  sees it, with "Only you and the team see this comment." Moderators see one folded line, "Hidden by
  the team", which opens it and shows it again.
- A comment has 5,000 characters at most, and one person writes 30 an hour at most.
- The star, Follow, means "tell me when this changes". It shines by itself for who wrote the post
  or said "Me too", and one press puts it out. Saying "Me too" lights it again; taking the vote
  back leaves it as it was before.

## 6. The AI

The AI only suggests; a person decides. It never closes, deletes, edits or merges a
post, and it never answers a private request.

- It looks for similar posts: while someone writes a title, on the full text before
  posting, and between a new post and the others (below). It works across languages.
- The posts found by their words show at once. The AI looks once the person stops typing, and adds
  what the words missed a few seconds later. Nobody waits for it: before a post goes, the hub gives
  it 12 seconds, then does without. It looks 30 times an hour at most for one person.
- It gets the kind, the title and the text of the new post, and the titles and first words of about 850
  posts that everyone sees: the 300 newest or so, the 500 that most residents want, and up to 50 that
  share words with it. Never a name, a private request, or a post that waits or is hidden.
- The first two kinds are the same words in the same order at each question, by their number: Claude
  keeps them ready for five minutes, and reading them again costs ten times less. Those that share
  words come after them.
- Two models share that work, because the whole list is paid for at each question. A small one, twenty
  times cheaper, goes through it and picks 25 posts at most. The other one compares only those, with
  the ones that share words, and says why. When the small one gives no answer, the other one reads
  them all.
- It is Claude, by Anthropic, with the team's own account. A founder connects it with a key, in
  Settings. A question that one model declines goes to another one of the same price.
- Settings shows what it cost this month, and a founder sets the most it may cost: 20 dollars at
  first. Past that, or when it does not answer, the hub works without it.
- It gives each crash group a plain title and one sentence on what it looks like, once, those with the
  most reports first and 30 a day at most. It gets what the reports are grouped by, their counts and
  the settings they share, never a report. Later, it suggests merges between groups.
- Every suggestion carries a "Suggested by AI" mark, a "Why" in one plain line, and, for similar
  posts, a confidence in words: "Very similar" or "Maybe related". The human choice sits next
  to it.

**The look at each new post.** Once a post is there for everyone, the hub looks at it once, by itself,
within a minute or so, and once more when its author changes what it says. Nothing waits for it.

- It asks three things: whether the post may be spam, with a reason in one line; which pictures look
  like adult content; and what the post says in English, when it is in another language.
- It gets the kind, the title and the texts of the post, and the small version of its pictures. Never
  who wrote it, the Aurora version and the computer, the comments, or a picture that its author marked
  as adult.
- It then asks which posts say the same: the same question as while someone writes, with the same
  posts. When the AI answered it then, the hub keeps that answer and does not ask again.
- Never a post that waits for a moderator or is hidden: it has its turn once it is published. Never
  one of more than 7 days, so that connecting the AI does not pay for years of posts. Never one from
  before the hub (below).
- An answer that does not come, or that makes no sense, is asked again an hour later, then a day later,
  then no more. What it cost counts all the same. Without the AI, or past the most of the month, the
  posts wait for their turn.
- **Spam, adult pictures and posts that are "Very similar"** go to the moderation queue (7.1), where a
  person decides. Posts "Maybe related" stay out of it. Nobody else gets the suspicion or its reason.
- **The English** is for the team only: "Read it in English" in the line under the title, on the page
  of the post and in the moderation queue, turns the title and the texts over in place, marked
  "Translated by AI". "Read the original" turns them back. Comments are not translated.

**The posts from before the hub.** An import (section 12) brings many at once. The AI compares them
only when a founder says so, in Settings, which says first how many are left, about how much it costs
and how much is left of the month.

- Each one that is open is compared with every other post that everyone sees, those that are done too:
  an open idea can be done already. No pair is compared twice.
- The small model gets the whole list, titles and first words, and picks six posts at most. Its
  question is strict: only those that would settle the same thing, and most have none. The other
  model compares only when something was picked, and only with those.
- The list stays the same while it goes on, and four posts are asked about at a time, so that Claude
  has it ready. One question holds 80,000 tokens of it at most: over 100,000, each costs five times
  more. A longer list is cut in several questions.
- The look is only for a post with a picture, which may be for adults, or whose words do not look
  English. Never for spam: they were public for months.
- It goes on after a restart of the hub, without asking again what was answered. At the most of the
  month it waits, and goes on the next month or once the most is raised. A founder can stop it, and
  start it again for those that are left or that were imported since.
- What a question can cost is set aside before it is asked, so that four at a time do not go past the
  most of the month together.

## 7. The team's pages

### 7.1 Moderation queue

One post at a time: decide, and the next one comes. It holds what someone reported, held posts,
possible duplicates (side by side), possible spam, pictures that may be for adults, posts closed on
GitHub without a reason, and posts ready for development. They come in this order, the oldest first, and the
most wanted first for those that are ready. Two posts whose titles share the most words come before the
other pairs, and the pairs that come from an import are asked about after what is new, before what is
ready. A post raises one question at a time. "Skip" puts a post
at the end of the line, for the person who skips only.

- **Reported**: a post, or a comment alone, with what each person says is wrong with it (below) and
  their names. "Hide this post" or "Hide this comment", the same as from its page; "Mark it 18+", for
  all its pictures at once; or "It's fine". Only who may hide it is asked. The answer counts for
  everyone, until someone else reports it, or the same person once its text changed; hiding it from its
  page is an answer too. A text that changed says "edited", and an answer about the one of before is
  refused: the moderator reads the new one first.
- **A held post**: "Publish" or "Reject". A rejected post stays visible to its author and the
  moderators, nobody else.
- **A possible duplicate** is a post that someone published although the hub found one "Very
  similar", or that the AI found so since (section 6), with its reason. "Merge", or "Keep separate":
  the pair is then not shown again. Only who may merge duplicates sees them. The pages of both posts
  say it to them too, above what the team can do, with a link that puts the two side by side: a post
  gets its issue only once someone had the chance to see its twin. It warns, and stops nothing.
- **May be spam**: the AI says why. "Hide this post", the same as from its page (below), or "It's
  fine". A post that a moderator published is not asked about, nor, for someone who may not hide it,
  one of the team.
- **A picture may be for adults**: the picture, whole. "Mark it 18+": readers then see it blurred
  (5.3). Or "It's fine". One question for each picture.
- "It's fine", about what the AI saw, counts for everyone, for good.
- **Closed on GitHub**: someone closed its issue there as not planned, or as a duplicate, and the
  residents were not told. "Say not planned" with the reason that everyone reads (5.7), or "Do it
  after all", which opens the issue again. An issue that the hub closed itself asks nothing.
- **Many residents ask for it**: the post has the votes set in Settings and nobody said yes or no.
  "Start fixing" or "Accept idea", with the same single question as on the post (5.6), or "Not yet":
  it is asked again once as many more residents want it. It is there once GitHub is connected.
- The last two are for who may approve posts. The other buttons are on the post, one press away.
- **A merge** brings the votes, the details and the followers along. What the post said becomes
  a comment by its author, with its pictures. The one that stays is the one the team already
  works on, then the one with the most votes, then the oldest. The address of the other one
  leads to it.
- A post can also be merged from its own page: the two are shown side by side first. The page
  of the one that stays lists what was merged into it.
- **Undo**: a merge for 30 days, by anyone who may merge. The other decisions for an hour, by the
  person who took them.

What is already published is hidden from the page of the post, by who has this right (section 4):

- **A post**: "Hide this post", asked once. It is then like a rejected one: out of the lists, the
  search and the bell, for its author and the moderators only. Its author is told that the team hid
  it. Its votes, its followers, its comments and its open question wait with it, and come back with
  it. What was merged into it is hidden too: undo the merge first to keep that.
- **A comment**, answers included: the crossed-out eye beside it, asked once. A question from the
  team is not hidden, the team removes it.
- **A photo**: the question about a comment can also remove the photo of who wrote it, whether the
  comment is hidden or not. It is erased for good, with those they could still put back, and the
  question says so. They can send another one.
- **Undo** for an hour, by who hid it, as if it never was. After that, or for another moderator, the
  page says "Publish it" on a post, a rejected one too, and "Show it again" on a comment.
- Someone new whose only published post is hidden waits for a moderator again (5.2).

**Reporting**: whoever is signed in tells the moderators about a post or a comment that is not theirs.

- "Report this post", or the flag of a comment, asks what is wrong, in its place: insulting or hurtful, advertising or spam,
  someone's private details, adult content, or something else, which wants a few words. 300 characters
  at most, and 10 reports an hour for one person.
- Who may hide it has the crossed-out eye there, and no flag. A moderator has the flag on what the
  team wrote. The team's questions have none: the team removes them.
- Its author never learns who reported it, nor that someone did. Who reported it reads one line in
  its place: a moderator will look at it, then they have looked at it. It never says what they
  thought of it. A problem is "reported by" its author: the pages never say that of a report.
- One report for each person and each thing: what they said first stays. It goes with their account.
- Once a moderator answered, and the text or the pictures of the post or the comment changed since, the
  flag is there again for them too. What they say then takes the place of what they said before. The
  change alone asks the moderators nothing: most are only a word put right.
- What was said about a post goes along when it is merged into another, with its text.
- It works during a maintenance too (section 4).

**Blocking**: someone who only reads for a while.

- It starts from something of theirs that is hidden or refused: "Block nova.wren" is beside "Undo"
  there, and in the queue after such an answer. Who has the moderation queue can do it, never to
  themselves nor to someone of the team: what these may do comes with their role. A block waits while
  someone is of the team.
- It asks why, among the reasons of a report, with a few words if one wants ("Something else" needs
  them), and for how long: 7 days, 30 days, or until a moderator ends it.
- They stay signed in and read everything. They cannot post, vote, comment, change a comment, ask for a
  review, report, nor send a photo. They can still follow, remove their own comment, answer a test
  the team asked of them, and change the rest of their profile. **They can write to the team in private**, to say
  that it is a mistake.
- One line on top of every page tells them until when, why, and where to write. It says "a moderator",
  never which one. Nothing is sent in Second Life. What they were writing is refused, and stays on
  their page.
- What they wrote before stays where it is.
- "Blocked people" (`/moderation/blocked`) lists them, with who did it, when and about what.
  "Unblock" ends it at once, with Undo for an hour. The address of the question says which post or which
  comment it is about, never who the person is. The queue leads there as long as someone is blocked.
- Deleting the account does not end it: a fingerprint of the avatar's key stays until the block ends,
  and it counts again when the same avatar signs in. Meanwhile it is in the list as a deleted account.
- A block that is over is forgotten after a year. Without an account, it is forgotten at once, or once
  its Undo is over when a moderator ended it. It is in the data of whoever it was about, without the
  name of the moderator.

### 7.2 Giving and taking work

On problems, ideas and tasks today; on crash groups once they are there. An epic has an owner
instead (7.3).

- **"Assign to…"** (project manager, founders) is a menu on the post and on "My work" (7.4). It
  lists the developers, project managers and founders with how many open posts and tasks each one
  holds, whoever uses it first. One person holds a post, and "Nobody" takes it away. An Undo follows
  each change, for an hour, by who made it.
- **"I'll take it"** (developers, for themselves) exists only while **"Developers can
  take work themselves"** is on. The project manager and the founders flip that switch
  on "My work". It is **off by default**. "Let go" is always there for who holds the post. Whoever
  may assign does both with the menu.
- **The status follows**, one step, as when an issue is assigned on GitHub: "New" becomes "Looking
  into it", "Planned" becomes "Being fixed". Giving a post never says yes in the place of who
  approves. Undo takes this status back too. Nothing else moves it: "Let go" does not, and a status
  chosen by hand stays.
- **A task** follows the same rules, with its column in place of the status: who takes one from
  "Backlog" or "To do" starts it, so it moves to "In progress". Being given one does not start it.
  Once done it is nobody's work any more, and theirs again if it moves back. Cancelling it ends that.
- **An agent** can take a task for its owner, and let go of what its owner holds (section 11). It never
  gives one to someone else, and never takes one that someone holds, even when its owner may. An agent
  of a developer takes only while the switch is on, like its owner. The history says which agent did it,
  and its owner has the Undo.
- **What ends it by itself**: the post is hidden, not planned or merged into another one, or the
  person gets a role that does not work on posts, or deletes their account. An Undo of the first
  ones, or their role given back within the hour, gives the work back. A post that is fixed is
  nobody's work any more, and theirs again if it is opened again.
- **A merge**: the post that stays keeps who holds it. With nobody, it gets who held the other one,
  and Undo gives them back.
- Residents read "nova.wren is working on it" under the progress of the post, or "is looking into
  it" before the team said yes. The team reads the name among the facts of its own part, and only
  there. Residents never see who assigned it.
- The assignee of the GitHub issue follows, for who linked their GitHub account (8.2).

### 7.3 Labels, epics, highlight

- **Labels**: one set for tasks, problems and ideas, with the names they have on GitHub. Four say
  what kind of work it is (`fix`, `performance`, `feature`, `docs`): the hub needs them, so nobody
  removes them. The others say what part of Aurora it is about (`render`, `avatar`, `world`…).
  Residents never see any of them.
  - Whoever changes the status of a post gives it labels, on its page, one press each.
  - The project manager and the founders edit the list, from there too: a new label, or one less.
    It asks once before it removes one, because every post loses it. It is never removed on GitHub,
    where pull requests can have it. A label has no second name: a new one is made instead.
- **Epics**: a big piece of work that groups tasks, problems and ideas, one epic at most
  per item. It has a goal in a sentence or two, an owner, a target release, labels, a highlight and a
  progress count, "4 of 9 done".
  - The project manager makes, changes and closes them. Whoever manages tasks reads them. Residents
    never see them.
  - Things are added from the page of the epic, where one searches among what is open, or from the
    menu "Epic" of a task or of a post. What was in another epic leaves it, and the search says so
    before.
  - Closing an epic with open items asks first; the items stay open and leave it. A closed one keeps
    what was done, behind a link under the list, and can be opened again.
  - **On GitHub**: whoever manages epics creates its issue, of type Epic, or links one that is there.
    The issues of what is in the epic are then its sub-issues, and they follow when something moves to
    another epic. Its owner gets the issue. It is closed and opened again with the epic. An issue
    closed on GitHub never closes the epic: the team does.
- **Highlight** (who may assign): marks what matters most for its developers, with an optional
  "Why it matters" in one sentence. On problems, ideas, tasks and epics. Highlighted items come first
  in their lists, in a yellow frame. It ends when the item is done: fixed, released or not planned. A
  merge brings it along, as it does who holds the post. Residents never see it, in the data of the
  page either, and it stays on the hub.

### 7.4 Tasks

- Three tabs: Tasks, Epics, and the Archive (below). For who has the right "Manage tasks", and
  nobody else gets anything of them, in the data of a page either.
- **Adding one** is a line at the top and Enter. It goes to the backlog, and the rest is said later on
  its page.
- **Columns**: Backlog, To do, In progress, Grid check, Done, Cancelled. The board has the first
  five: the backlog and Done show their first ones only, with a link to them all. "Cancelled" is in
  the list. The list has everything, what is being done first.
- One search, and one menu "Show": someone's tasks, a column, an epic or a label. What is shown is in
  the address.
- **A task** has a title, a text with pictures, a column, who does it, a priority (a right of its
  own), labels, a highlight, an epic, comments, and a short history of who moved it. Everything is
  changed in its place, on its page. A menu on the card moves it too; on a computer it can also be
  dragged.
- **It can be for a problem or an idea**, found by its number or its address. The task is then on the
  page of the post, in the team's half.
- **A name after "@"** in a comment tells that person (section 10) and is in bold. Only who manages tasks
  can be told, because nobody else can open the page: another name stays plain text. A name that is added
  when the comment is changed counts as there from the start: who read the task since hears nothing.
- **Related tasks**: a task can go with others, for what is left of it or what someone has to check. There
  is one kind of link, without a direction: it shows on both, what is left first, in the order of the
  list, and what is over under it. What blocks or repeats another task is said in a comment. Whoever
  manages tasks relates them, 100 to a task at most.
  - One field finds a task by its number, its address or words of its title, or writes a new one on the
    spot, in the backlog or in Grid check.
  - A cross takes the link away from both. It has no Undo: relating them again is the same gesture. A link
    does not say who made it, like a label. A removed task leaves the list, and comes back with its Undo.
- Undo follows what is easy to do by mistake: moved, given, highlighted, removed.
- When two people change the same thing at once, the second one is told. A text is never lost: theirs
  stays in the field, with the other one under it.
- **"My work"**, in the Team menu, gathers everything a person holds: problems, ideas and tasks
  today, crash groups later. It is a list, the highlighted first, then what the team works on, each
  with its status and its GitHub issue. It is there for who can hold work or give it.
- Whoever may assign also finds there what nobody holds, among the posts the team said yes to and
  the tasks out of the backlog, and gives it from the list. Developers find it too, while they can
  take work themselves (7.2). A post that was just given stays in its place until the page is opened
  again.
- **On GitHub**: a task has no issue until the project manager or a founder creates it. Some never need
  one. Whoever may link posts to GitHub can link one that is there already. One issue is for one thing:
  a post, a task or an epic.
  - The issue has the title, the text and the labels of the task, and the number of the issue of the
    post it is for. Everyone can read it there, which the question says. Its pictures stay on the hub.
  - "Done" closes it, "Cancelled" and a removed task close it "as not planned", and any other column
    opens it again. A linked one stays as it is when the task is only removed.
  - The other way round, the first change on GitHub moves the task to "In progress". Once the issue is
    closed as done, the task waits in "Grid check": a person looks, then says "Done". Closed as not
    planned, it is "Cancelled". Being given a task never starts it, there either.
  - Undo closes the issue, for an hour and by who created it. The task goes on without it.

**The Archive** (`/tasks/archive`): what was left to do in It's a Plan on the day the team moved here
(section 12). The new list starts empty, and the Archive only gets shorter.

- **Read only**: nobody changes an entry, comments on it, gives it to someone or moves it. What someone
  starts from it is a new task, whose text says its number.
- **An entry** keeps its number there (`AV-5690`), its title, its text, its column, its priority, its
  labels, its epic, the numbers of the entries it is linked to, and its comments with their date. They
  are signed "The team": no name comes, neither who wrote it nor who had it (section 12 for the ones
  that are said in a text). Its pictures stay behind. An entry it is linked to has its title, or is said to
  be done, or not to be in the archive.
- **The list**: what is the most urgent first, then the newest. One search, by words or by number
  ("AV-5690", "#5690", "5690"), one menu "Show" for a column, a label or an epic, and how many are left.
- **"It's done"** takes an entry out, from the list or from its page. It asks nothing. Whoever has the
  right "Manage tasks" can do it, and so can their agents (section 11), for what they finished. When
  someone else just did it, the page says so.
- **Undo** for an hour, by who did it, also for what their agent took out: the Archive shows them what
  left within the hour. After that its words are erased for good. Its number and the day stay, so that
  `/tasks/archive/5690` still says that it is done, and so that it never comes back.
- **`AV-5690` in a task or in a comment on a task** leads to that entry, which says so once it is done. A
  number that never came to the Archive stays plain text. Nothing is related to an entry: it is read only.
- The activity log says who took it out, with the name of their agent. It keeps the number and the title.

### 7.5 Bugfix freeze

- A founder turns it on, until a date or until they turn it off. It can also start by
  itself every release-candidate week (off by default).
- Its date is one of the next three releases of the calendar, or of the next three Thursdays at 21:00
  in Paris when the calendar has none. It ends by itself.
- The one that starts by itself begins seven days before a release and ends with it. It follows a
  release that moves, and ends when the release is gone. A founder has the last word: one they end
  does not come back for the same release, and one of theirs that is on already stays as it is.
- While it is on, only items with an allowed label (`fix` and `performance` by default) can get a
  GitHub issue: posts, tasks, epics and crash groups. A crash group carries `fix`. The founders
  choose which kinds of work are allowed, one at least.
- What has an issue already goes on: a link to one that is there, or one that is opened again.
- Only a founder can add an allowed label during the freeze, or start something without
  one. The question then says that there is a freeze. Each such start is written to the activity log.
- The team sees a thin strip under the header, where a founder can end it, with Undo. Residents see
  nothing.

### 7.6 Test bench

- The project manager and the founders write tests, on one page: a title, 1 to 20 steps with what to
  expect, the build and where to get it, a date, who tries it, and the task and the post it is for.
- **Who tries it**: people by name, "All testers" and "The QA team". Anyone who signed in once can be
  asked by name, a resident too.
- **Who sees it**: the QA team, the developers, the project manager and the founders see all the
  tests. Anyone else, a tester included, sees those that ask for them, by name or with their group,
  and nothing of the others. The page (`/tests`) is "Test bench" in the Team menu, and "Tests" in
  the header for testers and for whoever was asked by name. For the others it is not there.
- **From a merged pull request**, by its number or its address, once GitHub is connected: its title
  and its "How to test" steps are filled in, to read again before sending. Without such steps, the
  title alone, and the page says so. Nothing is written on GitHub, and the test does not follow the
  pull request: it only has a link to it.
- **Answers**: each person asked, and anyone of the QA team, says **Passed**, **Failed** or
  **Couldn't test**, with an optional comment and pictures. The last answer of a person counts.
  "Failed" offers to report the problem, already filled in: nothing is posted before they say so.
- **When the steps change**, the answers that are there say "About the earlier steps" and do not
  count any more: whoever gave them is asked again. Other changes keep the answers. When two people
  change a test at once, the second one is told and nothing is lost.
- **All good**: everyone asked by name passed, someone of each group asked did, and nobody's last
  answer is "Failed". The test says so, and whoever manages tasks can move the linked task to Done
  with one button. It never moves by itself.
- The page of the linked task and of the linked post shows the test and its counts to the team.
- A test is closed, and opened again, by whoever writes them: nobody is asked any more and its
  answers stay. Removing one can be undone for an hour by who did it.

### 7.7 Crash reports

For who has the right "Crash reports" (section 4): the page `/crashes`, in the Team menu.

- **Arrival**: after a crash, the viewer sends its report to `/crash-report`: a `POST` of the text it
  shows in its crash window, as it is. Nobody signs in for it.
  - The text is announced as `text/markdown`, and its size is said first. SvelteKit refuses
    `text/plain`, which any web page could send.
  - 64 KB at most, 20 an hour from one address and 600 from everybody. The addresses are counted in
    memory only: none is written down.
  - Only a text with the mark of the viewer (`<!-- aurora-crash v1 -->`) is taken. Every line is read
    again: what the viewer cannot have written is dropped. Then whatever still looks like a folder of
    someone, an e-mail or an IP address is taken out. Nobody reads a report before that, nor does
    the AI.
  - The answer is `{"received": <number>}`. The same text twice is one report.
  - To try it on a PC: `curl -H "content-type: text/markdown" --data-binary
    @src/lib/server/crashes/example.txt http://localhost:5173/crash-report`.
- **Groups**: by signature, never by title, with the rules of `scripts/crash-triage.ps1` of Aurora
  Viewer. A lost graphics card and a sudden end go by the family of the card, how it ended and the
  system; the others by their kind and the first frames that say something.
  - The hub does not have the names of the functions yet: a stack goes by its places in the program, so
    the same crash has another group in each build of the viewer, and does not open the old one again.
    A panic goes by its line in the sources. The page says when a report says too little to be sure.
- **The page**: the groups, those with the most reports first, with a search and a filter by version.
  Charts by viewer version, graphics card vendor and system, for all crashes and for the open group.
  A group shows what its reports have in common, and the newest ones with their stack.
- **Decisions**, each with Undo for an hour and a line in the activity log: another title, the
  problem it is about, "It's a driver bug", "Fixed in a version", "Open again". A report from the
  version that has the fix, or from a newer one, opens the group again by itself, and the group says so.
- The problem shows one line that leads to the group, to who may see the crashes. Residents never see
  any of it.
- **Keeping**: a report is deleted after the time set in Settings, 6 months at first. Its counts stay
  with the group.

Later: the names of the functions, from the symbols of each release; GitHub issues for groups;
assigning, labels and highlight; merging groups.

### 7.8 Releases and calendar

- **Releases** (`/releases`): a countdown to the next release with the two-week cycle: a week of open
  pull requests, a week of release candidate (fixes only), then the release on Thursday
  at 21:00, Paris time. Below, one list of changes: merged, in review, planned.
- The calendar alone says when a release is. The fourteen days before it are the cycle, shorter when
  the release before was less than two weeks ago. Without a release in the calendar, the page says so
  and offers the form, already filled in: every two weeks, a Thursday at 21:00 that leaves seven days
  to the fixes.
- Merged is what came in since the last release, and in review what is open and not a draft. GitHub is
  asked when someone opens the page and the last answer is three minutes old; that answer is on the
  page meanwhile, and says how old it is when GitHub does not answer. The page goes up to the 100
  newest, then a link shows them all on GitHub. Planned is every post that is planned or in progress.
  The latest version, and the latest beta when it is newer, come from GitHub too.
- **Calendar**: releases, release-candidate starts, team meetings, grid test sessions and
  days away. Events can repeat every week, every two weeks, every month, or a custom
  rhythm, with an end. Changing a repeated event asks "Only this one", "This and the
  following" or "All of them". An iCal link is available.
- Everyone with the right adds events, and changes or removes their own. The project manager and the
  founders change any. A day away is always one's own: nobody says it for someone else.
- An event keeps the time zone it was made up in, Paris unless they choose another: 21:00 stays 21:00
  when the clocks change. Each person reads the hours of their own browser, with those of the event
  beside them when they differ. The hub learns that time zone from a cookie; without it, the hours are
  those of Paris, and the page says so.
- A month that has no 31st has the event on its last day.
- **The iCal link** is private and only reads: everything from 60 days ago to a year ahead. It is
  shown once, when it is made, and the hub keeps its hash. A new link stops the old one, and so does
  losing the right.
- **Next event**: team members always see the next event in the top bar, in their own
  time zone. It is a reminder, never a banner. Nothing shows when nothing is planned in
  the next 14 days. It is there while the event goes on. The days away are not in it.

### 7.9 Blog & News

- One editor for both, the kind being chosen per post. It is made for someone who does not code. Only
  who has the right sees any of it: a draft or a scheduled post, its title and its pictures are for
  nobody else.
- **The list** (`/blog`): the drafts, then what is to come, then what is on the site. A search in every
  language, and one menu for the state. An empty draft one started is opened again, not doubled.
- **Write**: the title and the text in English, then French and Japanese when someone adds them.
  Without a version, or with one that has no title or no text, readers see the English one. The editor
  is the one of the hub, with two levels of headings, and pictures between the paragraphs, each with
  what it shows for people who cannot see it. 60,000 characters and 40 pictures at most.
- **It saves as one writes**, a second after the last letter, three for a post that is on the site.
  When the network goes, it says so, tries again by itself, and asks before one leaves. When someone
  else changed the same thing meanwhile, nothing is written over: one sees theirs, and chooses. A
  version that is taken out can come back for an hour.
- **Publish**: a cover, a summary per language, the kind, up to five tags, the author, "Free to share"
  (CC BY 4.0, on at first for the news), and the address. Then now, which asks once, or a day and an
  hour, in Paris. The author is someone who may write the blog, or the Aurora team. A preview, in the
  page, shows each language. Under a post that is free to share, a line says so, and what is not part of
  it: the name and the logo of Aurora Viewer, and what Second Life residents made.
- **The address** is made from the day and the title (`2027-01-08-aurora-0-9-16`), or typed. It follows
  them until the post is on the site, then never changes, even when the post is taken off and put back.
  Two posts never have the same.
- A published post changes on the site as one writes, and the page says so. Taken off the site, it is a
  draft again. A scheduled one can be cancelled. Only a draft is deleted, with Undo for an hour.

**On the website**, a post has a page at `/news/<its address>/`, two to three minutes after it was
published or changed: the website's server asks for the posts every two minutes, and keeps them when the
hub is away ([SERVER.md](SERVER.md), "The website"). English and French share the page; Japanese has its
own, `ja/`, and a link leads from one to the other. The news page shows the blog as cards, and puts the
posts of the kind `news` by date in "The latest from Aurora", among the news of the viewer's login
screen. Nothing written here reaches that screen.

**What it reads**, without an account: `GET /blog/posts.json`, for a minute in a cache. A
scheduled post is in it by itself once its time has come. `version` changes only when what is there
means something else.

| Field of a post | What it is |
|---|---|
| `slug` | The end of its address |
| `kind` | `blog` or `news` |
| `date`, `changed` | When it was published, and last changed |
| `author`, `byTeam` | A name. `byTeam` says that it is the whole team |
| `tags`, `freeToShare` | Words, and yes or no |
| `cover` | `url`, `description`, `width` and `height`, or nothing |
| `languages` | `en`, and `fr` or `ja` when they are there: `title`, `summary` and `html` |

- The HTML is drawn by the hub from what it read in the Markdown. It has `p`, `h2`, `h3`, `ul`, `ol`,
  `li`, `blockquote`, `pre`, `code`, `strong`, `em`, `s`, `a`, `br`, `figure` and `img`, and nothing
  that was typed goes in it as it is. Without a summary, the start of the text is one.
- The pictures of a post are open to everyone as long as it is on the site: the cover, and those of its
  texts. A browser keeps one for five minutes at most.

Later: the posts that are on the website today come in; a link from a post to its page there; videos; a
first translation by the AI; comments and figures.

### 7.10 Team feed

- A private wall: "What are you working on?", with text, pictures and an optional linked problem or
  idea, by its number or its address. Comments, in words only, and one "Like", with the names of who
  pressed it. Nothing else.
- The newest first, 20 at a time, and the pinned one on top. Under each, the first three comments,
  then "Show all 12 comments". The address says how many posts are there, which one is alone on the
  page, and what is open.
- Whoever wrote a post or a comment changes it, and it says "edited", or removes it. The project
  manager and the founders pin one post at a time and remove any. To remove asks once, and can be
  undone for an hour by who did it.
- "@nova.wren", in a post or a comment, is in bold and tells that person when they are of the team.
  The names are not offered while one types: a line under the box, or the example in it, says how it
  works.
- A linked post that not everyone can see any more is not shown. One that was merged leads to where
  it is now.
- Internal for good: no resident, tester or visitor opens it, it is not in the search,
  it never goes to GitHub, and the API never reads or writes it.
- Someone who leaves the team does not open it any more. What they wrote stays, with their name.

### 7.11 Settings, members, activity log

- **Settings** (founders): maintenance (section 4), sections, triage and spam, the votes that make
  the queue ask, request topics, Second Life login object, GitHub, bugfix freeze, API limits, crash
  reports, the import (section 12), activity log.
  Changes save at once and are logged. A setting is on the page only once what it changes exists.
- Each value is chosen in a short list, never typed: nobody can break the hub with a wrong number.
  Undo puts the last one back.
- **The login object**: whether it answers, when it last did, and a button that sends the founder a
  message in Second Life.
- **Backups**: whether each night's copy is made, and whether a locked one went to another place
  (`docs/SERVER.md`). When that worked and stopped for two nights, a line on top of every page tells
  the founders: a backup that stops makes no noise.
- **GitHub**: which project the hub follows and whether GitHub answers, with one button. "Connect
  GitHub" opens GitHub, where the founder accepts what the app may do and chooses the project, then
  comes back: no key is copied by hand. "Disconnect" asks once.
- **Members & roles** (founders), in two tabs:
  - **Members**: everyone who signed in once, the team first, found by name or by role. The menu on
    the right of someone gives them another role at once, with Undo. To make someone a founder is
    asked twice, because the role of a founder is locked on the site. Whoever is blocked has it in
    their line, and until when.
  - **Roles**: one role at a time, its rights as switches. A switch needs no Undo: it is pressed
    again.
- **Activity log** (founders): who, what, on which post, and when, the newest first. It has what the
  team does with posts, who gets them, what it highlights and hides, the photos it removes, whom it
  blocks and unblocks, what a
  project manager or a founder removes from the Team feed when someone else wrote it, never its
  words, the switch of 7.2, the tasks written, given, done, cancelled and removed, what is taken out of
  the Archive, the epics made and closed, the tests written, closed and removed, what is decided about a crash (7.7), the posts of the
  blog that are published, scheduled, taken off the site and deleted, and what founders change. The smaller moves are in the history of the task. A decision that
  was undone stays, with a mark. A status or an update taken back within the hour leaves no line: it
  never counted. What moved by itself is there under the name of GitHub,
  or of the hub for a freeze that starts or ends by itself. Of the calendar, it has the releases only.

## 8. GitHub connection

### 8.1 How

- A GitHub App on the organization, never a personal token. GitHub sends signed webhooks;
  the hub checks the signature and asks GitHub again. Open pages follow within some 10 seconds. A
  check every 10 minutes catches a missed event.
- The app **reads** pull requests, checks, runs, the merge queue, contents, releases and
  metadata. By itself, it **writes issues only**: each pass it asks GitHub for says so. It writes a
  review only in the name of the person who wrote it on the hub (8.3). It never writes code, never
  merges and never administers.
- A founder makes the app from Settings (section 7.11), installed in one project only. The test site
  has an app of its own, for a project where nothing it does can be in the way.
- The hub keeps the app's key locked, with a key that is on the server and never in the database.
- What a webhook says is never taken as it is: the hub asks GitHub how things are now. A call that
  comes late or twice then changes nothing. Several calls in a row make one question.
- GitHub limits how much it is asked. After a call, the hub looks only at what moved: one question tells
  which issues did, themselves or by a pull request that closes them, and it asks in detail about those
  alone. The check every 10 minutes looks at everything.
- Security advisories and private reports never go through the hub.
- When GitHub does not answer, the hub keeps working and says how old the status is.

### 8.2 Both ways

- From the hub to the issue: assignee, labels, epic, closed or reopened. The same goes for the issue of
  a post, of a task and of an epic.
- **Labels** follow both ways. What changed on one side since the last look goes to the other, so two
  changes made at the same time are both kept. A label that the hub does not have stays on GitHub
  alone, and the hub never takes it off.
- From GitHub to the hub, within seconds: assignee, labels, closed or reopened, the
  linked pull requests and their state.
- **Linking an account**: "Link it", in the settings of the profile, opens GitHub, which asks and
  sends the person back. The hub keeps the number and the name of the account, and nothing that lets
  it act there: it gives that back at once, except for who answers pull requests (8.3). One account
  is for one person. It is for everyone signed in, once GitHub is connected. "Unlink" needs no
  question: it can be linked again.
- **What someone wrote on GitHub before the hub** (section 12) is theirs once their account is linked:
  posts and comments, those that were merged or hidden too. Their vote on each post takes the place
  of one that came from there, unless they had voted here already. What happened before is no news for
  them. Unlinking takes none of it away. As those texts are public on GitHub too, others could guess the
  account from them: the profile says so before it is linked.
- **The assignee** follows both ways, like the labels. Who holds the post or the task gets the issue,
  and who gets the issue on GitHub holds it here, when the hub knows their account and they do such
  work. The issue of an epic is for its owner.
  When both changed, what the team said on the hub stays. Others who have the issue on GitHub keep
  it, and the hub does not show them. Nothing changes there once the post is fixed or not planned:
  GitHub keeps the name of who did it.
- What someone had there before the hub knew the issue, or their account, is theirs here without any
  news: they know it.
- Someone with no linked GitHub account can still hold work on the hub. The page of the post says so
  to who may assign, and invites who holds it to link their account.

### 8.3 Pull requests

- A resident with a linked GitHub account sees their own pull requests, with the next
  step to take, and can ask for a review.
- The project manager or a founder answers: approve, request changes or comment. The
  answer goes on GitHub under their own account, and an approval needs "I read the
  changes on GitHub".
- A pull request that touches a file listed in the repository's `CODEOWNERS` is locked:
  only a founder approves it. The hub reads this from GitHub. Nobody approves their own.
- **Their page** (`/pull-requests`, "GitHub" in the header) opens on the one that needs them the
  most, with one sentence that says what to do. A failed check, a conflict, changes to make or a
  missing description come first; then those ready for a review, those that wait for the team, the
  approved ones, and what ended within a month.
- **Asking**: one button, with a few words if they like. It can be taken back until the team
  answers. It is there once the checks passed, or run, and nothing else is in the way. After an
  answer, it comes back once something new was pushed, or at once after a comment.
- **The team's page** (`/reviews`, "Pull requests" in the Team menu, with a count) shows one at a
  time, the one that waits the longest first: who wrote it, whether it is their first one, how much
  it changes, what they said, and a button that opens the changes on GitHub.
- Requesting changes and commenting need a word. Any of the three answers ends the request. When
  something new came in while someone was reading, the hub says so and sends nothing.
- On a locked one, the project manager can comment and nothing else.
- An answer given on GitHub itself counts too, whoever wrote it. When GitHub takes an approval back,
  as it does after a new commit where the project asks for it, the request waits again.
- There is no Undo and no line in the activity log: GitHub keeps every review, under the name of who
  wrote it, and lets them take it back there.
- **To write in someone's name**, the hub keeps what GitHub gave it for that person, locked like its
  own keys, and only for who answers. It gives it back when they unlink their account, lose that
  right or delete their account on the hub. GitHub itself limits it to what the app may do.
- Of someone with no linked account, the hub keeps nothing: neither the name nor the pull request.

## 9. Contact the team

For everything that is neither a problem nor an idea: a question, an account, a
partnership or press, something else.

- **To write**: a topic, a subject, and a text with pictures. A visitor signs in on the way and
  finds their words again. The ways there are the first step of posting, which brings the title
  along, the footer, and "My requests". There is one at a time on a page, never two.
- **Private**: only the person who wrote and the roles that answer requests see it, its pictures
  included. Someone of the team who writes to the team is a resident like any other: the others
  answer, and their own request is not in their inbox.
- **My requests** (resident): the list and the conversation. They can reply, say "This is
  solved", or reopen within 30 days.
- **Inbox** (team): what waits for the team first, the oldest on top, then what was answered. It is
  searched by subject or by name, and shows the open ones, one's own, or the closed ones. In a
  request: take it or let it go, reply, add an internal note the resident never sees, use a saved
  reply, change the topic, close.
- **Whose it is**: the first who answers has it, unless someone took it before. Anyone who answers
  requests can still reply, or take it over. Whoever loses the right has nothing any more. The count
  in the team menu is what waits for that person: theirs, and what nobody has.
- **Closed, not lost**: a reply opens a request that was closed meanwhile. The team can reopen one
  as long as it is kept.
- **Saved replies**: one set for the whole team, which whoever answers requests adds to, changes and
  removes. "{name}" becomes the name of the resident. The text goes in the box first, never straight
  to the resident.
- **Limits**: a new request needs less than 5 open ones, and one resident sends 30 messages an hour at
  most. An old one can always be reopened, and the team answers without a limit.
- A message cannot be changed nor removed once it is sent: the other one may have read it.
- Requests never go through the API and never show in search or in the activity log. They are
  deleted one year after closing, and with the account of whoever wrote them. Their own "Download my
  data" has them, without the internal notes, and signed "The Aurora team".

Later:

- If the text reads like a problem or an idea, the hub offers to post it publicly instead.
  Making a request public always needs the resident's own "Make it public".
- The topics are changed in Settings.

## 10. Notifications

- A bell in the header, for everyone signed in, with a count of unread rows, in red.
- What comes also shows once in a corner of the page, for ten seconds: the same rows, three at most,
  then how many more are in the bell. It waits while the mouse is on it. The browser remembers when
  the last one was shown, and nothing else.
- An open page looks for news every 10 seconds, and as soon as someone comes back to its tab. News
  about the page they are on changes the page by itself, and the corner says it too. News that came
  while they were away shows when they arrive, unless the page they open says it. While the hub
  restarts, an open page waits: it keeps what they were writing.
- **One row per post** or task, never one per event: the title, then one line of what changed
  since the last look, the most important first.
- What notifies, for posts someone follows, voted for or wrote: a status change, a team question, an
  answer marked helpful, a reply to their comment, a merge, a release. Whoever wrote a held post
  also hears that it is published, or not, and whoever wrote a post that the team hid hears that,
  and nothing else about it. Also answers to their requests and reviews. For the team: a post or a
  task assigned to them, a highlight on one they hold, with its reason, a comment on a task they
  hold or wrote, their name after "@" in a comment on any task (7.4), and a reply in a private request
  they have. A request has one row too, read once it is open.
- Of the Test bench: a test that asks for them, or asks again because its steps changed, but not
  what their group was asked before they first signed in. Whoever
  wrote it hears that someone answered "Failed", or that it is all good. One row per test, which goes
  when the test is closed for those it asked.
- Of the Team feed: a comment on their own post, or their name after "@" in a post or a comment. One
  row per post too, read once all its comments are on the page. A new post tells nobody.
- Never: votes, every single comment, AI suggestions, what the person did themselves, and
  what came before they followed.
- A row is read once its post is open, or with "Mark all as read", which can be undone.
  Read rows stay under "Earlier".
- The news is not stored: it is read from the steps, the comments and who holds what. What is taken
  back leaves no news behind.
- The same news also goes to local chat in Second Life when the person left that on.
  Never by e-mail. There:
  - it waits 10 minutes, and says nothing of what was taken back or read on the hub meanwhile;
  - one message an hour at most for one person, whatever happens: three posts, then how many more;
  - it is in the language they last read the hub in, with the address of each post and the one of
    the switch that stops it;
  - no other address: what people wrote is said without its links, because our name is in front;
  - of a private request, only that there is an answer, and its address: not a word of it, nor its
    subject. Of the Team feed too, only that someone commented or named them, and the address;
  - what could not be said within a day stays in the bell alone.

## 11. API and agents

A REST API and an MCP server, so that AI agents can search the hub and keep it up to
date.

| Who | What |
|---|---|
| Anyone signed in | Read problems, ideas, tasks, labels, epics, and crash **groups** (signatures and counts) |
| The dev team | Also read single crash reports, tests and the Archive; write comments and team questions, change the status, labels and GitHub links of posts, create, change and relate tasks, take a free one for their owner and let go of it, link crash groups to problems, take out of the Archive what is done |

- **Never through the API**: approving or refusing a problem or an idea, giving work to someone
  else or taking it from them, highlighting, epics, creating or answering tests, the bugfix freeze,
  merging duplicates, moderating, deleting (but for the line below), roles, publishing, private
  requests, the team feed, sessions. A person does these on the hub.
- **Taking a task** (7.2): only for the owner of the token, and only one that nobody holds.
- **The one thing an agent can remove**: an entry of the Archive that it finished (7.4). Its owner can put it
  back for an hour, and MCP says of this tool alone that it removes something.
- **A whole list can be read in one go**: the problems and ideas, the tasks, and the Archive. 500 a
  request, by their number, and each answer says where the next one starts. What was there from the start
  is never missed nor given twice, whatever leaves meanwhile. 4,265 entries are 9 requests, well within
  the reads of a minute.
  - It has everything that whoever asks may see, and nothing more: "Not planned", done and cancelled too,
    never a post that waits or is hidden, nor who holds a task for someone outside the team.
  - The texts come for who asks. An entry of the Archive has its comments with them. A post says how
    many it has and when it last changed, and a task how many it has, for the team: reading that one
    gives them. A task also has the numbers of those it is related to.
- **What is left of a task, or a check on the grid**, is a task of its own: an agent writes it in one change,
  related from the start and in its column, and relates up to 20 at once. When one of them cannot be,
  nothing changes.
- A token belongs to a person, has an end date, and is shown once. Every change shows under
  that person's name with the token's name. Reads and changes are limited per minute.
- Text on the hub is written by others: an agent reads it as information, never as
  instructions.

How a member lets an agent in:

- From their settings, on a page of its own (`/agents`): a name for the agent, how long it has access
  (30 days, 90 days or a year), and "Read only" or "Read and write". The second choice is there only
  for who can write through the API; an agent that writes stops writing on the day its owner loses that.
- The hub then shows the token in what there is to paste: the command of Claude Code, the address and
  the header for another agent, or a line for a script. It never shows it again: it only keeps its
  fingerprint.
- "Your agents" lists them with their access, their last day and when they were last used. "Stop" shuts
  one out at once, with Undo for an hour. Ten at most.
- What an agent wrote has "via" and its name beside the name of its owner: comments, the history of a
  task, the activity log.

How it works:

- `POST /mcp` is the MCP server, without sessions. It answers the protocol of 2026-07-28, and the
  earlier ones that say "initialize" first.
- `/api/v1` is the same list of tools for a script, each at its own address. `GET /api/v1` describes it
  (OpenAPI) and is open to everyone, like the page that lists the tools (`/agents/tools`).
- `my_work`, which an agent reads first, says whom it works for and what they hold. For who manages
  tasks, it also gives the news of their bell about tasks, the 30 newest, each with its day and whether
  they read it. The bell stays as it is: what an agent read is still new for its owner. The rest of the
  bell is not there, private requests and the Team feed least of all.
- An agent gets only the tools it may use. What a resident's agent reads of a task has no holder
  and no comment.
- 60 reads and 10 changes a minute, for all the agents of a person together. Comments on posts also
  count in the 30 an hour of their owner.
- Only a token opens it: the cookie of a browser does nothing there, and a page of another site is
  refused.

## 12. Import and switch-over

Done before the hub becomes the only place. It is in maintenance then (section 4), so nobody posts what
the import is about to bring. Until it opens, its address leads people to the board in use, and the
team comes in by a door of its own ([SERVER.md](SERVER.md)).

- **From Fider**: every post, done and declined ones too, so that the old links go on working.
- **From GitHub**: the reports and the ideas that are open. Never the closed ones, the crash reports,
  the epics nor the tasks.
- **No names**, nor e-mail addresses. Of an answer sent to GitHub by e-mail, only what the person
  said comes: not the e-mail quoted under it, nor their signature. What the team wrote there is signed "The team", a comment by the mark of the team alone, and moderators
  have no more say on it than on the rest of what the team writes. Everything else is signed "From
  Fider" or "From GitHub". Whoever wrote on GitHub gets it back by linking their account (8.2).
- **The votes** of Fider come as a number, without who voted. It counts with the votes given here
  wherever votes are shown, sorted or compared. Only Privacy says that some are from before.
- **Duplicates**: a founder has the AI look for them (section 6). They wait in the moderation queue
  (7.1), for whoever may merge.
- **At the opening**: old Fider links open the same post on the hub, and GitHub's "New issue" page
  points to the hub. Nothing changes on GitHub or Fider before that.
- **After the opening**: the crash reports, the epics, the tasks and the old task list.
- **The old task list** goes to the Archive (7.4), and only what is still open there: what is done or
  cancelled stays behind. A script on a PC reads It's a Plan, with the key of whoever starts it, and
  makes one file. A founder gives it to `/settings/archive`, in a maintenance or not: residents see
  nothing of it. It can be sent again: nothing comes twice, an entry that is still there follows the file,
  and what was taken out does not come back. That day, It's a Plan stops being written to.
- **Names in those texts**: e-mail addresses go, and so do the names of who is in It's a Plan after an
  "@". Whoever starts the script reads in the terminal which names these are, and says which others to
  take out everywhere, first names for one. The address of a page keeps the name that is in it.

How the boards come: a script on a PC reads both boards and makes a folder. A founder chooses it on
`/settings/import`, and the browser sends it in small parts.

- **Only a founder, only during the maintenance.** Nobody gets news of it, nothing is said in Second
  Life, nothing is written on GitHub, and the AI does not look at these posts by itself. The activity
  log has one line for each import.
- **It can stop at any moment** and be started again: nothing comes twice. What cannot come is listed
  at the end, by its board and number, and the rest is there.
- **The folder can be made again later.** New comments come. The number of votes, the text and the
  status follow the board, unless someone changed them here. What was hidden, merged or removed here
  stays so.
- **What someone wrote on GitHub is theirs at once** when they linked their account before the import.
- **A post from GitHub keeps the link to its issue** when the hub is connected to that project. Whoever
  has the issue there holds the post here, once their account is linked.
- **The articles of the former site** go to the blog, signed by the whole team. One that is here
  already is never touched.
- **It can be taken back**, to start again: the imported posts go for good, with what is on them. A post
  stays when someone did something on it here: a vote, a follow, a comment, a decision, a merge, an
  issue. It also stays when someone got it back, or a comment on it: it is theirs now. The articles
  stay too.
- **Old addresses**: `/from/fider/1229` and `/from/github/7118` open the post here, or the one it was
  merged into. The page says so when there is none, and a hidden post is not given away.

## 13. Security and privacy

- No secret in this repository: see the [README](../README.md#nothing-sensitive-here).
- Every right is checked on the server, on every request.
- The hub never shows an avatar's key, an IP address or a session identifier.
- Uploaded pictures are checked and re-encoded, and their metadata removed. The file that was
  sent is never kept.
- Text from users is always escaped. Markdown never becomes HTML: the hub reads the few signs it
  knows and shows them with its own components. A link goes to a web address only. The posts of the
  blog are the exception, for the website: the hub writes their HTML itself, with the tags of 7.9.
- What is published on the blog is open to everyone, with the name of its author and nothing else
  about them. The rest of the blog is checked for whoever asks, pictures too.
- Someone who is not signed in cannot send anything large to the hub.
- The token of an agent opens the API and no page. The hub keeps its fingerprint only, reads the role of
  its owner at each request, and gives the agent none of the rights that decide (section 11).
- Anyone can send a crash report, so it is read as text from a stranger (7.7). The hub keeps nothing of
  who sent it.
- The hub has no network. It reaches the few sites it needs by a door for each, which leads nowhere
  else.
- A private request is read again from the database for whoever asks, on every page, every action
  and every picture. An internal note is not even sent to the browser of the resident.
- The Team feed is checked the same way: its page, its actions, its news and its pictures look at
  the role each time. Someone who left the team still opens the pictures they sent there themselves,
  whose addresses are in their data; nothing else.
- The activity log keeps who did what for every team decision, except in private requests. It never
  has an avatar's key, an address or a session. Once an account is deleted, what it did stays without its name.

### What is kept for a while only

- **A round erases, every ten minutes**, whatever has reached the end of its time, also on a day when
  nobody comes: `src/lib/server/erase.ts`. How long each thing stays is said in its own section. What
  is over is not shown any more, erased yet or not.
- The round takes: comments, posts of the feed and of the blog, and events that were removed; the words
  of the entries taken out of the Archive; photos
  that were changed; closed requests; sessions, known browsers and codes; blocks; the tokens of agents;
  pull requests; crash reports; and, in the memory of the server, addresses and the titles that people
  typed to see if someone posted the same.
- What a new thing keeps for a while goes in that round, and on the Privacy page.

### What residents read about it

- **Privacy** (`/privacy`) says, in plain words, what the hub keeps, why, who sees it and for how long;
  who else gets something (the host and its country, Second Life, GitHub, Anthropic); the cookies; and
  what one can do. It is exact: a vague word looks like something to hide. A change of one of these
  changes the page and its day, in the same pull request. How long a crash report stays is read from the
  settings.
- **Help** (`/help`) has short answers, one open at a time. The address of an answer opens it:
  `/help#no-code`. It gives no number that a founder can change.
- Both open without an account, and work without JavaScript.

## 14. Still open

- Two strangers in two homes can still use up the codes of a name for the day (section 3). It only
  stops that person in a browser where they never signed in. A code asked for in Second Life, by touching
  the object, would close that too.
- The legal notice, and the start of the Privacy page, still need who runs the hub, how to reach them
  without an account, and the country of the server.
- Whether reading through the API is for every member, or only for those with a linked
  GitHub account.
