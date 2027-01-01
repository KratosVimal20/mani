# Goal plans

Status: agreed on 30 December 2026. Step 1 of the build order is live.

A saving goal in MANI says how much and by when. A **plan** adds how to get there: what to do today, whether you are ahead or behind, and what to change if it isn't working. A plan is always optional. A goal without one works exactly as it does now.

## What the person sees

- **A Today card on Home.** For example: "Spend at most RM 30. Earn RM 50 for your iPhone. You are RM 20 ahead."
- **Three kinds of notification,** each of which can be switched off:
  - morning: today's target
  - 11 pm: how today went
  - once a week: how the week went, and a suggested change if one is needed
- **A rhythm that suits them.** Daily targets, one amount for the week, or only the deadline with no reminders.
- **A pause button** for sick days and holidays.
- **A small cheer** at 25%, 50%, 75% and 100%.

Someone who wants to save RM 50 this week picks the weekly rhythm and does it whenever they like. Someone who drives Grab after work picks daily targets.

## Making a plan

By hand, from the goal's page:

| Question | Example |
|---|---|
| Rhythm | Daily, weekly or deadline only |
| Which income counts? | Transactions labelled "grab" |
| How much may I spend a day, apart from fixed bills? | RM 30 (optional) |
| How much comes from my salary each month? | RM 800 (optional; MANI's auto-saving already does this) |
| Which days can I do more? | 2 hours on weekdays, 7 on weekends (optional) |

Or by talking to an AI, which asks the same questions and saves the answers in MANI. The plan is then there in every new chat, and the AI can compare it with what really happened.

Someone with no side income leaves that question out. Their plan is then only about spending less.

## How today's target is worked out

Example: an iPhone for RM 4,250 in 85 days needs **RM 50 a day**.

**What counts as progress today** = income that counts + (daily spending limit − what was spent)

| Today | Result |
|---|---|
| Limit RM 30, spent RM 10 | RM 20 is already covered, so only RM 30 of Grab is needed |
| Limit RM 30, spent RM 45 | RM 15 too much, so RM 65 of Grab is needed |

The Today card and `get_plan` show the amount for what was really spent so far, so it grows with each expense. With a limit of RM 30 and a target of RM 30, spending RM 5 means RM 5 of Grab. The day only counts as done when even the whole limit could be spent.

**The next days:**

| What happened on day 1 | Next days |
|---|---|
| Made RM 70, so RM 20 ahead | RM 30, then back to RM 50 |
| Made RM 150, so RM 100 ahead | Two rest days, then RM 50 |
| Made nothing | RM 50.60 a day: the gap is spread over all the days left, unless the person chooses another way |

So being ahead gives time off soon, and being behind never causes one huge day. Dividing what is left by the days left would not do this: being RM 20 ahead would lower tomorrow's target by only 24 sen.

With RM 800 saved from salary three times before the deadline, the daily target in this example falls from RM 50 to about RM 22.

With "2 hours on weekdays, 7 on weekends", the same RM 350 a week becomes about RM 29 on a weekday and RM 102 on a weekend day.

You can also choose the amounts yourself, such as RM 30 on weekdays and RM 100 on weekend days. The app then asks for exactly those, and only spreads what you missed. Public holidays you add count as weekend days.

## Catching up on a missed day *(built)*

When a finished day (or week) fell short, the Today card asks how to catch up. Each choice shows what it means for today. With RM 8.79 missed on 31 December:

| Choice | What happens |
|---|---|
| Spread until the last day | RM 0.51 more today, a little every day |
| By tomorrow | RM 4.40 more today and tomorrow |
| Pick a date | Shared out over the days until then |

- Until there is an answer, it is spread.
- The answer can be changed on the goal's page. It covers everything missed so far. If another day is missed later, MANI asks again and keeps what was already agreed.
- Days that can carry more take a bigger part. Days off and paused days take none; a pause moves the catching up to after it.
- The plan has a setting "When I miss a day": ask me (the default), spread it, or next day.
- Claude can ask the same question and save the answer (`choose_catch_up`).

## Several goals

All goals grow at the same time. Each needs its own amount left ÷ days left, and the day's money is split in that proportion.

| Goals, counted from 30 December | February goal | June goal | Split |
|---|---|---|---|
| February RM 100, June RM 500 | RM 1.67 a day | RM 2.75 a day | 38% / 62% |
| February RM 500, June RM 100 | RM 8.33 a day | RM 0.55 a day | 94% / 6% |

If the money cannot cover both, MANI says so early. It does not wait until the first deadline is missed.

## Wallets

Linking a goal to a wallet stays optional, and one wallet can hold several goals. Both already work. New: the wallet shows how much of its balance belongs to each goal and how much is free, and warns when the goals add up to more than is in it.

## When someone falls behind

When the daily target has grown by a quarter (RM 50 to RM 62.50), MANI offers three ways out: a later deadline, a smaller goal, or spending less. It shows the new daily amount for each. It never changes the deadline or the amount by itself.

## Using it from an AI

Today the connection can read goals and what a plan asks for today, but not add or change them. The one exception is the answer on how to catch up, which it can save. New actions:

- add or change a goal
- make, change or pause a plan
- read today's target and the last days or weeks *(built: `get_plan`)*
- put money into a goal

When a goal is added without a plan, MANI's answer tells the AI to ask: "Would you like a plan for this?" The person can say no. The AI still cannot delete anything.

Each AI has to be allowed one by one. At the moment that is Claude, and programs on the person's own computer. Others, such as ChatGPT, need their own address added and a test each.

## Limits to know about

- **MANI only knows what has been entered.** If today's Grab money or lunch is missing, the 11 pm note is wrong. So the note also asks whether anything is missing. The Today card already says when no spending was entered the day before.
- **Reminder sound.** Notifications use the phone's own sound. A home screen web app cannot choose a different one.
- **Everything here is guidance.** MANI records money; it never moves any at the bank.

## Build order

Each step is useful by itself.

1. **One goal, one plan.** The form, the target rule above, the Today card and pause. *Built.* Until step 4, only one goal at a time can have a plan.
2. **Notifications.** Morning, 11 pm and weekly. This needs the bill reminders to be live first.
3. **AI actions.** Reading today's plan is *built*. For the actions that change something: first, goals need the protection transactions already have, so that an open MANI tab cannot overwrite what an AI just changed. The catch-up answer has this protection; the rest of a goal does not yet.
4. **Several goals.** The split, the wallet view and the early warning.
5. **Falling behind and cheers.**
6. **Other AIs,** one at a time.

## Still to decide

1. **When does progress become money in the goal?** Suggested: MANI counts it every day, and the weekly review asks "Put RM 215 into iPhone?" with one tap. The other way is to add it every night without asking, but then a forgotten expense puts money in the goal that isn't there.
2. **When do the morning target and weekly review come?** Suggested: 8 am, and Sunday at 8 pm. Each person can change both.
