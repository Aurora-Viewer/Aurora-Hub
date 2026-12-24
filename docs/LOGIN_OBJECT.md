# The object "Aurora Hub Login"

A prim in Second Life that says the 6-digit codes of the hub, and its news. Its script is
[in-world/aurora-hub-login.lsl](../in-world/aurora-hub-login.lsl). A person sets it up: an AI agent
never goes on the grid and never handles its key.

## How it works

1. The object calls the hub and asks "is there something to do?". The hub keeps the question open
   until there is, 25 seconds at most. The object asks again at once, all day long.
2. Someone types a username on the hub. The object is given that name, asks Second Life who it is,
   and answers with the avatar's key and the username of today: an old name works too. With them come
   the day the account was made and whether it has payment info on file, as on any profile: the
   first posts of new accounts are read before they show ([SPEC.md](SPEC.md), section 5.2).
3. The object is given the code, and says it to that avatar. It shows in their local chat, wherever
   they are in Second Life.

The news of the posts someone follows goes the same way ([SPEC.md](SPEC.md), section 10). It leaves
when nobody waits for a name or a code, and one message at a time: each one stops the script for two
seconds, so a code never waits behind more than one of them.

**The object has no address.** The one Second Life can give to an object changes each time the
region or the script restarts. Here the object calls the hub, never the other way round, so a
restart changes nothing: it calls again. The hub needs no way out to the network either.

If the object is away for more than a few seconds, the sign-in page says so in plain words, and
nobody loses a try.

## Set it up

Each site has its own object and its own key. For the real one, write `real` in place of `test`.

1. **Make its key**, on the server. It is shown once, and the hub only keeps its fingerprint:

   ```sh
   sudo /usr/local/lib/aurora-hub/login-key test
   ```

2. **In Second Life**, on a parcel that allows scripts, make a prim. In its contents, first add a
   notecard named `hub` with two lines:

   ```
   https://<the address of the hub>
   <the key>
   ```

3. Add a new script, replace its text with the whole file `aurora-hub-login.lsl`, and save it with
   Mono ticked. The object takes the name "Aurora Hub Login" and tells its owner: "The hub answers.
   I am ready." The text above it says "DO NOT DELETE", what it is for, and whether the hub answers:
   green when all is well, orange when not.

4. **Keep it there**: tick "Locked" in the build window, so that nobody deletes it by mistake, and
   check that the parcel does not send objects back by itself (About land › Objects › auto return).

Whoever can open the notecard has the key: keep the object no modify and no copy for everyone else,
and share it with no group. Someone with that key could sign in as anyone.

## When its script changes

Open the script in the object, replace its text with the new file, and save it. The notecard stays, so
the key does not change. The hub works with the script of before too: it only knows less, so it keeps
nobody waiting.

## Day to day

- **Is it well?** The text above it says so. Its owner can also touch it: it says when the hub last answered. It also says by itself
  when the hub stops answering, and when it is back.
- **Two are better than one.** A second object with the same notecard, in another region, takes over
  while the first region restarts. They share the work.
- **A key that someone may have seen**: make a new one, and paste it in the notecard. The one before
  stops working at once.

## Limits

| What | How much |
|---|---|
| A code | 10 minutes, once, only in the browser that asked for it |
| Wrong codes | 5, then whoever typed them waits until the code is over |
| Codes for one avatar, from one browser where they signed in before, or else from one address | 3 an hour, 6 a day; those that served do not count |
| Codes for one avatar, from everyone else together | 6 an hour, 12 a day |
| Names looked up from one address | 20 an hour |
| News for one person | one message an hour |

Those of Second Life, and what the hub does to stay far below:

| What | Second Life | Here |
|---|---|---|
| Calls of one object ([llHTTPRequest](https://wiki.secondlife.com/wiki/LlHTTPRequest)) | 25 in 20 seconds, then none for as long as it keeps trying | one at a time, and the hub lets an object leave once a second at most |
| Time for an answer | 60 seconds | 26 at most |
| Errors 500 and above | 5 in 60 seconds | the script waits 15 seconds after each |
| Size of an answer | 16 KB for a Mono script that asks for it, 2 KB otherwise | ten short tasks, or one piece of news |
| One message ([llInstantMessage](https://wiki.secondlife.com/wiki/LlInstantMessage)) | 1,023 bytes, cut beyond. An accent is 2 of them, a Japanese letter 3 | cut by the hub before that, never in the middle of an address |
| Messages for one owner in one region | 2,500 every 30 minutes | news: one every 5 seconds at most, so 360 |
