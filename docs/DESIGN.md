# Aurora Hub: how it looks

The hub is for Second Life residents who are not always at ease with computers.
Ergonomics first, then looks: beautiful, clean, never busy. What each page does is in
[SPEC.md](SPEC.md); every page is drawn in the
[mockup](https://claude.ai/artifact/LDoCv7qU23m3QbEYfCHbPS).

## 1. Principles

1. **One main action per screen**, violet. The rest is outlined, a text link, or behind
   "More".
2. **Say it once.** Never the same count, status, title or action twice on a page. Before
   finishing a page, look for anything shown twice and remove the second copy.
3. **Few boxes, few lines.** A section is a heading and its content on the page background.
   Cards are for list items and for one key panel at most. Never a box inside a box.
4. **Few controls in view.** Sort and filters fold into one small menu. At most three tabs
   or filters visible.
5. **Icons where they are well known** (bell, star, dots, link, flag, pencil, trash, copy);
   words for what is not obvious to a resident. The star follows a post; the bell is the
   notifications, and only that.
6. **Always say what happened** after an action, in place, with Undo when it makes sense.
   Prefer Undo to a confirmation. A question in place is for what others see at once, such
   as creating a GitHub issue.
7. **Use the width.** A desktop page is never one narrow centred column. Only running text is
   limited, to 720 px, or 760 px for the text of a post, which is larger.
8. **Colours have a job.** Violet: the main action and the selected state. Teal: links and
   "live". Red: the count on the bell, errors, and what cannot be undone. Status colours:
   statuses only. Yellow: a highlighted item only. Amber strip: the bugfix freeze, the maintenance,
   and a block for whoever is blocked. Amber frame: an internal note.

## 2. Tokens

| Token | Value | Use |
|---|---|---|
| `bg` | `#070B1F` | page |
| `surface` | `#0E1330` | cards, panels, hovered rows |
| `surface-2` | `#151B3D` | hover, secondary buttons, chips |
| `divider` | `#1A2044` | 1 px lines between rows |
| `border` | `#232A4D` | outlines where one is needed; hover `#3A4475` |
| `field` | `#0A0F26` | inputs, with a `#2C3560` border |
| `text` | `#EEF1FB` | main text |
| `text-2` | `#B8C2DE` | secondary text |
| `text-3` | `#9AA6C6` | short meta lines only, 14 px or more |
| `primary` | `#7C3AED` | main buttons, white text; hover `#6D28D9` |
| `violet` | `#8B5CF6` | accents, selected borders |
| `violet-text` | `#C4B5FD` | violet text on dark |
| `violet-soft` | `rgba(139,92,246,.16)` | selected backgrounds |
| `violet-faint`, `violet-line` | `rgba(139,92,246,.08)`, `.45` | a question that waits: its fill, its border |
| `teal` | `#5EEAD4` | links, "live" |
| `success` | `#4ADE80` on `rgba(74,222,128,.12)` | done |
| `amber` | `#FCD34D` | looking into it, freeze, what only the team sees |
| `amber-soft` | `#2A210F` | under the freeze line, the maintenance line and the internal notes: opaque, because amber over the blue page turns grey |
| `indigo` | `#A5B4FC` on `rgba(129,140,248,.16)` | planned |
| `danger` | `#F87171` on `rgba(248,113,113,.12)` | errors, destructive |
| `warn` | `#FB923C` | team counts |
| `unread` | `#DC2626`, white text | the count on the bell |
| `highlight` | `#FACC15`, fill `rgba(250,204,21,.06)` | highlighted items |

- **Radius**: 8 px for cards and panels, 6 px for buttons, inputs and chips. Nothing else.
- **Type**: Inter. H1 `clamp(30px, 3.2vw, 40px)` 700, letter-spacing -0.02em; H2 22/30 600;
  H3 19/28 600; body 17/26; small 15/22; meta 14/20. Nothing under 14 px. Tabular figures for
  numbers.
- **Spacing**: 8 px grid. Page top 48, between sections 56, between list items 12, card padding
  24.
- **No** gradients, glows, shadows or emoji, with two exceptions: the glass blur of the header
  and its menus, and one soft aurora light behind the heading of resident pages. Team pages have
  none: they are calm work screens.

## 3. Layout

- Content box: 1280 px at most, side padding 48 (24 on a phone). From 1100 px, a wide main column
  and a light side column; they stack on a phone. On the page of a post, that column
  is 348 px wide and stays in sight.
- **Header**: full window width, side padding `clamp(16px, 4vw, 48px)`. Logo and sections on the
  left; on the right, in this order: language, Post, bell, profile. Team members get the "Team"
  menu, opened on hover, click or Enter, and the next calendar event. There is no left side menu.
- Where the header has no room (under 1600 px), the next event moves to one thin line under it, with
  no border of its own. With a freeze on, the freeze line comes first, and the line of a
  maintenance and the one of a block before it. Under 1200 px, the account is its photo alone. A phone has the next event first in its menu.
- **Footer**: one slim line with the disclaimer, Help, Contact the team, Privacy, Legal notice.
  "Contact the team" is not there on a page that already has it.
- **Help**: a heading for each moment (signing in, posting, after, the account), in two columns that
  fill by themselves, and one folded line per question. **Privacy**: four short sentences first, each with
  its icon, then one table; on a phone, each of its lines is a title with its three answers under it.

## 4. Components

- **Buttons**: 52 px high, 48 px in the header and in tables. Primary: violet, white text.
  Secondary: `surface-2` with a border. Text button: teal, at least 44 px high. Destructive:
  `danger` text, and a filled red only on the confirming step.
- **Post row**: vote box on the left (56 × 64, arrow over the number, violet when voted), then the
  title, one meta line ending with the status, and a one-line excerpt. Nothing on the right, but
  the star in the list of what one follows.
- **Post page**: what people wrote on the left, what one can do on the right. On the left, on the page
  background: the title, one meta line, the text at 18/29, then the comments. On the right, a column
  of 348 px that stays in sight while the comments go by: a card with "Me too" and its count on one
  wide button, the star, and how it is going; the team's part, for the team only; then the
  quiet links, "Correct what you wrote" and "Report this post". Under 1000 px, one column: the title,
  how it is going, the team's part, the text, the comments, and a bar at the bottom of the window
  with "Me too", the star and the way to the comments.
- **The vote** is `primary` while it is what the page asks for: not for the team, nor once someone
  voted, nor on a post that is done or not planned. Then no main button competes with another.
- **How it is going**: six steps, one under the other, each a dot, a word and its day. A `primary` dot
  with a tick for what is done, a ring in the colour of the status for now, an empty ring for what
  comes. The newest line is under the step of now: an update of the team, or "Testers can try it now
  in the beta". Who works on it follows, by name, then "Earlier news", folded. For the team, whose
  part says the status, and on a phone, the steps are folded; the newest line never is.
- **The team's part**: a card that reads like the facts of a post. With GitHub, the violet button
  "Start fixing" or "Accept idea" first. Then one line for each fact: a word in `text-3`, what it is,
  and a small arrow when it can be changed; the whole line is the button (the class `fact`). Then "Update" and
  "Question" side by side, and three dots for what is done less often: highlight, link, merge, not
  planned, hide. One question at a time takes the place of all of it, with a real example in it. What
  was done is said there, with Undo. A highlighted post has its 2 px `highlight` frame around this card.
  On a phone, the whole part is folded under its name.
- **Three dots** (`MoreMenu`): what is done less often, on a card or in a part. Never the only way to
  the main action. The focus comes back to them after a "Cancel".
- **Question from the team**: a card on top of the comments, on `violet-faint` with a `violet-line`
  border while it waits, a violet chip, the question in larger letters, its answers under it, then one
  button, "Answer". Once answered, it is one folded line on `surface`.
- **What someone said** (`Bubble`): one look everywhere, never small: a comment, a message of a private
  request, a comment on a task or on the wall of the team, an answer to a test. A 48 px photo, or the
  first letter of the name, violet for one's own, and a box: the name, its chips, the age, then the
  text at 18/28, 17/26 on a phone. The box is `surface` on the page and `surface-2` on a card. Under
  600 px of room, on a phone or in a column, the box is alone: a photo is there, 28 px, before the
  name, and the letter is left out. 16 px between two of them, no line. One that is removed or hidden
  is one line in a box of its own (`FoldedBubble`).
- **Comment**: as wide as the text of the post. What the team wrote has the "Aurora team" chip and is
  on a violet background, here and in a private request: elsewhere, everyone is the team or a tester,
  and nothing says so. Pencil and trash on one's own only, always there. The comment is changed in its
  place. A moderator has a crossed-out eye there on those of others, and whoever else is signed in a
  flag: with a mouse, they come when it is over the comment; its question opens under the text. A
  hidden comment is one folded line, with Undo beside it, or under it when there is no room.
- **The box that writes a comment**: the text first, the tools and the button on one line under it, or
  on two when it is narrow.
- **Reporting**: "What is wrong with it?" and the reasons as buttons that wrap, the chosen one with a
  `violet` border on `violet-soft`; one line to add something; then "Send" and "Cancel". Once it is
  sent, one quiet line with a filled flag takes its place, and the flag that opened it is gone.
- **Private requests**: a list as wide as the page; once one is open, the list stays beside it, 340 px
  wide, and the open one is a `surface` card. Under 1000 px they take turns, with a link back. A row
  is the subject, one meta line that starts with the state, and the start of the last message.
  The waiting ones are `amber`, the answered ones `success`, the closed ones `text-3`.
- **Inbox**: the same, and the card is a decision card: whose it is, the topic and "Close it" are on
  the right. The box has two uses, "Reply" and "Internal note". A note has an amber frame, a lock and
  its name, in the box as in the conversation: nobody can take one for the other.
- **Decision card**: two zones. Left two thirds, the content: title, one meta line, body. Right
  third, the decision: the status in coloured words, one line of context, then the main action and
  the quieter ones. The status and the main action are at the same place on every card. The zones
  stack under 1000 px.
- **Pull requests**: one decision card, and the others under it, one line each: the title, the number,
  and where it is on the right, with its icon and its colour. What someone has to repair is
  `danger`, what is ready for them `violet`, what waits for others quiet, what is done `success`.
- **Reviews**: the same card. "Open the changes" comes before the field, because it is what to do
  first. Then the text, the box to tick, "Approve", and the two others side by side under it.
- **A field inside a card**: the class `words`, for a line as for a text. It grows with what is
  written.
- **Moderation queue**: one decision card, and the title of the next one under it. What was just
  decided is said above the card, with Undo. Two posts to compare share the content zone, side by
  side. Every answer is a full-width button, the main one first; the question that creates an issue
  takes the place of the buttons. A picture to decide about is shown whole, across the content zone,
  in place of the text. A reported comment is there alone, with its pictures; on
  the right, one short block for each report: what is wrong, their words, then who and when.
- **Blocked people**: the question in one card on top, only when one comes from something hidden: why and
  for how long as buttons that wrap (`ChoiceChips`, the same as in a report). Under it, one line each:
  the reason in bold and the words, then the facts, and "Unblock" on the right, under them on a phone.
- **Team feed**: one card per post, the post on the left half and its comments on the right one, behind
  a `divider` line; under it on a phone. The box on top is one line that looks like a field
  and opens where it is. "Pinned" is a `violet-text` fact of the meta line. What one can do with a
  post or a comment is icons at the end of its first line, never a menu. Up to three names beside
  "Like", then "4 people", which opens the names.
- **Team menu**: a shield, the word "Team", and a `warn` dot when work is waiting. Each row has its
  count, dark on `warn`. On a phone the same rows are in the menu, whose button has the dot.
- **The issue of a task or of an epic**: "GitHub" and its number, as one more line of the facts beside
  the text. The link "Create the GitHub issue" is among the quiet ones under them, and the question
  opens in its place.
- **My work**: rows, not cards: the icon of the kind, the title, the status, the issue, and who holds
  it on the right, as a menu for who gives work. On a phone, one under the other. A highlighted row
  has its frame and fill, and "Super important" with the reason under the title.
- **Board card**: title, one quiet meta line, the holder's avatar, and at most one signal (Urgent,
  High, a failed check, or the highlight, which wins). Everything else is on its page.
- **Tasks**: one line of controls over everything: the field that adds one, the search, one menu, and
  two icons for the board and the list. No main button: Enter adds. The columns have no box, only
  their name and count; the one a card is dragged over gets a fill. On a phone they are one under the
  other, and the backlog shows three. What was done is said at the bottom of the window, with Undo,
  because the task may be far down the page.
- **The Archive**: rows like the list of tasks, with the number first in the meta line. How many are left
  is beside the search. "It's done" is a quiet button on the right, under the text on a phone; what left
  within the hour is one line each on top, with Undo. Its page is a card of text, with nothing to change.
- **A task**: a decision card. The text is on the left. On the right, its few facts, each a word and
  the menu that changes it, then the labels, then the quiet actions. Under the text, after a `divider`
  line, the tasks it goes with: rows like those of an epic, "2 left of 5" across from the title, what is
  over behind one line that opens, then one field that finds a task or writes a new one. On a phone they
  come after the facts. Comments and the history are under the card, on the page background.
- **Test bench**: rows, those that wait for one first, with their day on the right; the others have
  their counts there, each with its icon, and "failed" in `danger`. What is closed is behind a quiet
  link at the end.
- **A test**: a decision card. The steps are on the left, each with its number and "Expect:" under
  it. On the right, the build and the day, then the three answers, full width, one under the other.
  The text and "Send my answer" come under them once one is chosen. Who answered what is under the
  card, on the page background, as wide as the steps, with the answer after the name.
- **A new test**: one card. The steps on the left, the build and what it is for under them, who tries
  it and by when on the right. What fills it in from a pull request is one line above the card.
- **Epics**: rows, with who answers for it and a thin bar with "4 of 9 done". The page of an epic is
  a decision card too; under it are its items in rows, and what looks for others to add.
- **Crashes**: the figures and three charts in one `surface` card, then one row per group: the title,
  one meta line, the status, the count. An open row is a decision card in its place in the list. Its
  status is then beside the decisions only. A stack is folded, in a monospace block on `field`.
- **Blog & News**: rows, not cards: the title, one meta line with the kind and the languages, the state
  in the middle, and when on the right. The controls over them are those of the lists of posts.
- **A post of the blog**: the two steps in one frame, each with its number; on the right, "Saved" in
  `text-3`, the state, and one button that leads on. **Write**: the title is a field without a frame,
  as big as it will be read; the languages are on the right, 300 px wide, under the text on a phone.
  **Publish**: three `surface` cards of the same width, in the order one thinks of them; the only
  violet button is in the last one. The preview is under them, over the full width.
- **Someone else changed it**: a `surface` card over what one was writing, its title in `amber`, two
  outlined buttons of the same weight, and what they wrote folded under them.
- **Chart**: bars in one colour, `violet` on a `surface-2` line that is the total, each with its name
  and its number above it. Never more than six bars: the others are together in the last one.
- **Tabs**: 17/24 600, a 3 px violet line on a `divider` baseline, arrow keys. Tabs with an address
  of their own, as in the profile, are links.
- **Members**: one row each, with the photo, the name, one meta line, and the menu of their role on the
  right (under the name on a phone). A role that is locked is a lock and a word, not a dead menu.
  Someone who gets another role stays where they are in the list until it is opened again.
- **Chips**: 44 px high, outlined; the chosen one is `violet-soft` with a violet border. For a short
  choice under tabs.
- **Calendar**: a month of light lines, no boxes in boxes. An event is one line: the icon and colour of
  its kind, the hour, the title. Several days are one bar. Today is a violet number. The details open
  in a card in their place, over the rows under them. A phone has the list of the coming days only.
- **Releases**: one panel with the time left in big figures, and the two weeks as two bars of 48 px,
  filled up to today: a white mark with "Today" on it. The week that is over steps back. Under it,
  tabs with their counts over one plain list: title, who, when.
- **Labels**: a dot of its colour and its name, never a coloured chip: colours stay for the statuses.
  To choose, they are chips of 36 px, the chosen ones as above. One that is not for this person has a
  lock in place of its dot, and a line under them says why.
- **A button that waits**: outlined, its words in `text-3`, still in its place, with why under it. It
  can be focused and read out, and does nothing.
- **Activity log**: who, what with the link of the post under it, and when. No heading over the
  columns: each says what it is.
- **Photo**: a square with the radius of a button, 40 px in the header and beside a comment, 88 px on
  the profile (64 on a phone). Without one, the first letter of the name on violet.
- **Settings**: rows with the label and a one-line hint on the left, the control on the right.
  Switches are for settings only; an action on a page is a button with a pressed state. A menu saves
  what is chosen in it, and says so under it, with Undo. A switch that needs another one is dimmed,
  and its hint says which. Two columns
  from 1000 px. What cannot be undone asks once, in the place of the button that was pressed.
- **AI agents**: the form is the card, and the token takes its place, once, inside what there is to paste:
  a monospace box on `field` with "Copy" over it. Their owner's agents are beside it, one row each. What an
  agent wrote has "via" and its name in the quiet line after the age.
- **Posting**: a thin violet bar says how far one is, then one question at a time. Similar posts
  are plain rows, as in the lists. Only a question that needs an answer, "Is it this one?", is a
  card. What happens next is on the right, in three short lines.
- **Editor**: one outlined field with its tools above the text, icons only, and what is sent under
  it. What is typed looks as it will be read. Pictures are small ones under the text, each with a
  cross and "Adult content" to tick.
- **Pictures**: two side by side under the text, one under the other on a phone; a press opens them in
  full. An adult one is blurred, with "Adult content" and "Show" on it.
- **Inputs**: 52 px high, label above, hint below, a real example as placeholder.
- **Notifications panel**: 400 px, anchored under the bell; a full-width sheet on a phone. One row
  per post: the icon and colour of what happened, the title on one line, the age, then what changed.
  Unread titles are bold. The count on the bell is red, and stops at "9+".
- **News that just came**: the same rows, 400 px, in the bottom right corner, with a violet outline and
  a cross. It is the only thing that comes over a page by itself, and it leaves by itself.
- **AI**: a small "Suggested by AI" label with the sparkles icon in `violet-text`, right under the
  reason it gives. Never a robot, never its own colour scheme.
- **A post in another language**, for the team: "Read it in English" is the last fact of the meta line.
  Pressed, the title and the texts turn over in place, and the line says "Translated by AI", then "Read
  the original".

## 5. Statuses

The same words, colours and icons everywhere. Icons are from [Tabler](https://tabler.io/icons).

| Key | Colour | Icon |
|---|---|---|
| `new` | `text-2` on `surface-2` | `circle-dot` |
| `review` | `amber` | `eye` |
| `planned` | `indigo` | `calendar` |
| `working` | `violet-text` on `violet-soft` | `tool` |
| `fixed` | `success` | `circle-check` |
| `released` | `success` | `rocket` |
| `declined` | `text-3` on `surface-2`, never red | `circle-minus` |

Those of a group of crashes:

| Key | Colour | Icon |
|---|---|---|
| `open` | `text-2` | `circle-dot` |
| `driver` | `indigo` | `cpu` |
| `fixed` | `success` | `circle-check` |
| `back` | `amber` | `refresh-alert` |

Those of a post of the blog:

| Key | Colour | Icon |
|---|---|---|
| `draft` | `text-2` | `pencil` |
| `scheduled` | `indigo` | `calendar` |
| `published` | `success` | `circle-check` |

## 6. Accessibility

- Everything works with the keyboard. Focus is always visible: a 3 px `#A78BFA` outline, 2 px
  away. A closed menu gives the focus back to its button.
- Real buttons, links, labels and tables. `aria-pressed` on toggles, `role="switch"` on switches,
  `aria-label` on icon-only buttons, and a polite live region for what an action did.
- Colour never carries the meaning alone: always an icon or a word with it.
- Targets are at least 44 px. Nothing important appears on hover only. The flag and the
  crossed-out eye of a comment are the one exception, so that twenty comments are not twenty flags:
  they are always there on a touch screen, and with the keyboard as soon as they have the focus.
- `prefers-reduced-motion` removes the movements. Nothing blinks.
- Every page works at 390 px wide without sideways scrolling.
