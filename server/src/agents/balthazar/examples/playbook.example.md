<!-- CABINET-EXAMPLE-PLAYBOOK: delete this line once you have written your own playbook. -->

# Outreach playbook (example, replace with your own)

Balthazar reads this whole file before every research and every draft. It is your
source of truth: who you are, what you have built, how you like to write, and
which email pattern fits which kind of company. Balthazar never invents experience
that is not written here.

Keep this file private. It lives in `data/agents/balthazar/playbook.md`, which git ignores.

You (or your own coding agent) can fill it in by following the sections below.
Write in plain language. Facts beat adjectives.

---

## 1. Goal and approach

- What you want these emails to achieve (an introduction, a conversation, a specific role).
- Whether emails should name a role or stay open-ended.
- The central formula you want every email to follow.

## 2. Non-negotiable rules

List every rule as a short bullet. Examples of the kind of rules people write:

- Tone: direct, conversational-professional, no flattery.
- Things never to mention (internal product names, confidential details, grades).
- Length: roughly how many words and paragraphs.
- Attachments: always attach the resume.
- Names to avoid, phrases to avoid.

Balthazar also enforces the hard rules in `profile.json` (banned phrases, word range,
maximum CC count) with code, so a draft that breaks them is rewritten before it
reaches Gmail.

## 3. Experience bank

The facts Balthazar may use. One subsection per job or project:

### 3.1 Current role
- Title, company, dates.
- What you built, in terms of what the system does.
- Integrations, scale, reliability work.

### 3.2 Project
- What it does, who it is for, the hardest engineering part.
- Which kinds of companies this project is the strongest proof for.

(Add as many as you need. Keep a skills inventory at the end.)

## 4. Research method

How deep Balthazar should research, which sources to trust, what counts as enough.

## 5. Company type to proof point mapping

A table: company type, strongest proof points, which template family.

| Company type | Strongest proof | Template |
|---|---|---|
| Example: voice AI | Project X + current role | Template 3 |

## 6. Recipient routing (To and CC)

Who goes in To and who in CC for early-stage, mid-size and large companies.
How many CCs at most. Balthazar only ever uses addresses you paste in; it never guesses.

## 7. Email templates

Write each template with placeholders in square brackets. Give each one a number
and say when to use it, when it is restricted, and when it is prohibited.

### Template 1 (name it)
**Use when:** ...
**Subject:** ...

Hi [Name],

[Paragraph pattern]

(Do not include a sign-off here. Balthazar appends your exact signature from
`profile.json` to every draft.)

## 8. Subject lines

Good and bad subject lines.

## 9. Quality checklist

Everything that must be true before a draft is good enough.
