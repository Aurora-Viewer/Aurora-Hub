// Aurora Hub Login: the object that says the sign-in codes of Aurora Hub in Second Life.
// How to set it up: docs/LOGIN_OBJECT.md.
//
// It calls the hub and asks "is there something to do?". The hub keeps the question open until
// there is, 25 seconds at most, and the object asks again. It has no address of its own, so nothing
// is lost when the region or the script restarts: it calls again.

// A notecard in the object. Line 1: the address of the hub. Line 2: the key of this object.
string NOTECARD = "hub";
string NAME = "Aurora Hub Login";

vector GOOD = <0.37, 0.92, 0.83>;
vector TROUBLE = <1.0, 0.62, 0.25>;

float NO_ANSWER = 70.0;       // Second Life gives up on a call after 60 seconds
float AFTER_A_PROBLEM = 15.0; // and refuses calls after five errors in a minute
float NO_NAME = 8.0;          // for a name that Second Life never answers about

string hub;
string secret;
key reading;
integer line;

key call;
integer lastAnswer;
integer problem;

list lookUps; // three by three: the request, the task, the avatar once known
list answers;

// The text above the object. Everyone can read it: never the key.
show(string news, vector colour)
{
    llSetText("!!! DO NOT DELETE !!!\n" + NAME
        + "\nI say the sign-in codes of Aurora Hub in local chat."
        + "\nWithout me, nobody can sign in.\n \n" + news, colour, 1.0);
}

ask()
{
    string body = "{\"key\":\"" + secret + "\",\"answers\":[" + llDumpList2String(answers, ",") + "]}";
    answers = [];
    lookUps = [];
    call = llHTTPRequest(hub + "/in-world",
        [HTTP_METHOD, "POST", HTTP_MIMETYPE, "application/json", HTTP_BODY_MAXLENGTH, 16384], body);
    if (call == NULL_KEY) llSetTimerEvent(AFTER_A_PROBLEM);
    else llSetTimerEvent(NO_ANSWER);
}

answer(string task, string avatar, string username)
{
    answers += "{\"id\":\"" + task + "\",\"avatar\":\"" + avatar
        + "\",\"username\":\"" + username + "\"}";
}

work(list tasks)
{
    integer count = llGetListLength(tasks);
    integer i;
    // The names first: each message below stops the script for two seconds.
    for (i = 0; i < count; ++i)
    {
        string task = llList2String(tasks, i);
        string who = llJsonGetValue(task, ["who"]);
        if (who != JSON_INVALID)
            lookUps += [llRequestUserKey(who), llJsonGetValue(task, ["id"]), ""];
    }
    for (i = 0; i < count; ++i)
    {
        string task = llList2String(tasks, i);
        string avatar = llJsonGetValue(task, ["tell"]);
        if (avatar != JSON_INVALID)
            llInstantMessage((key)avatar, llJsonGetValue(task, ["text"]));
    }
    if (lookUps == []) ask();
    else llSetTimerEvent(NO_NAME);
}

default
{
    state_entry()
    {
        // What residents read in front of the code.
        llSetObjectName(NAME);
        show("Starting", TROUBLE);
        if (llGetInventoryType(NOTECARD) != INVENTORY_NOTECARD)
        {
            show("Not set up yet: my notecard is missing", TROUBLE);
            llOwnerSay("Put a notecard named \"" + NOTECARD + "\" in me: the address of the hub, then my key.");
            return;
        }
        reading = llGetNotecardLine(NOTECARD, line);
    }

    dataserver(key request, string data)
    {
        if (request == reading)
        {
            if (data == EOF)
            {
                show("Not set up yet: my notecard needs two lines", TROUBLE);
                llOwnerSay("The notecard needs two lines: the address of the hub, then my key.");
                return;
            }
            data = llStringTrim(data, STRING_TRIM);
            if (line == 0)
            {
                // With or without the last slash.
                if (llGetSubString(data, -1, -1) == "/") data = llDeleteSubString(data, -1, -1);
                hub = data;
                line = 1;
                reading = llGetNotecardLine(NOTECARD, line);
                return;
            }
            secret = data;
            reading = NULL_KEY;
            llOwnerSay("Calling the hub…");
            ask();
            return;
        }

        integer at = llListFindList(lookUps, [request]);
        if (at == -1) return;
        string task = llList2String(lookUps, at + 1);
        string avatar = llList2String(lookUps, at + 2);
        if (avatar == "" && data != "" && (key)data != NULL_KEY)
        {
            // An old name works too: the hub wants the one of today.
            lookUps = llListReplaceList(lookUps, [llRequestUsername((key)data), task, data], at, at + 2);
            return;
        }
        if (avatar == "") data = "";
        answer(task, avatar, data);
        lookUps = llDeleteSubList(lookUps, at, at + 2);
        if (lookUps == []) ask();
    }

    http_response(key request, integer status, list metadata, string body)
    {
        if (request != call) return;
        // Another site at this address could answer 200 too.
        if (status != 200 || llJsonValueType(body, ["tasks"]) != JSON_ARRAY)
        {
            // Said once, not at every call.
            if (status != problem)
            {
                show("The hub does not answer. I keep calling.", TROUBLE);
                if (status == 401) llOwnerSay("The hub does not know my key. Is it the last one it made?");
                else llOwnerSay("The hub does not answer (" + (string)status + "). I keep calling.");
            }
            problem = status;
            llSetTimerEvent(AFTER_A_PROBLEM);
            return;
        }
        if (problem != 0 || lastAnswer == 0)
        {
            show("Working: the hub answers", GOOD);
            llOwnerSay("The hub answers. I am ready.");
        }
        problem = 0;
        lastAnswer = llGetUnixTime();
        work(llJson2List(llJsonGetValue(body, ["tasks"])));
    }

    timer()
    {
        ask();
    }

    touch_start(integer count)
    {
        if (llDetectedKey(0) != llGetOwner()) return;
        if (problem != 0 || lastAnswer == 0) llOwnerSay("The hub does not answer. I keep calling.");
        else llOwnerSay("The hub answered " + (string)(llGetUnixTime() - lastAnswer) + " seconds ago.");
    }

    on_rez(integer start)
    {
        llResetScript();
    }

    changed(integer change)
    {
        if (change & (CHANGED_INVENTORY | CHANGED_OWNER)) llResetScript();
        // The call that was open is lost with the region.
        if ((change & CHANGED_REGION_START) && secret != "") ask();
    }
}
